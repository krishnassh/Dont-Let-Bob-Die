import { DurableObject } from 'cloudflare:workers'
import { canFeed, FEED_EVERY_MS, LIMITS, maxSeconds, RESCUE, rescueLead, utcDay } from '../src/config'
import { NEEDS, type Need } from '../src/needs'
import { pickRescuer } from './rescuers'
import { viewersShown } from './viewers'
import type { FeedReply, Save, ServerMessage, State } from '../src/types'

// D1 history only; nothing here identifies a person.
// ponytail: created on first use, so there is no setup step. Move to D1 migrations when the schema first changes.
const HISTORY = [
  'CREATE TABLE IF NOT EXISTS saves (id TEXT PRIMARY KEY, feed_number INTEGER NOT NULL, country TEXT NOT NULL, save_ms INTEGER NOT NULL, pct REAL NOT NULL, created_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS country_days (day TEXT NOT NULL, country TEXT NOT NULL, feeds INTEGER NOT NULL, PRIMARY KEY (day, country))',
]

type Meta = { born_at: number; deadline: number; died_at: number | null; total_feeds: number; last_country: string | null }

/**
 * The one Bob. A Durable Object runs one thing at a time, and `feed` does all its reading and writing
 * without awaiting in between, so two requests can never see the same state.
 */
export class Bob extends DurableObject<Cloudflare.Env> {
  private sql: SqlStorage
  private lastSent = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  // ponytail: per-minute attempts live in memory and reset if the object is evicted; the daily limits are stored
  private attempts = new Map<string, { minute: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    void ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK (id = 1), born_at INTEGER, deadline INTEGER, died_at INTEGER, total_feeds INTEGER, last_country TEXT);
        CREATE TABLE IF NOT EXISTS countries (code TEXT PRIMARY KEY, feeds INTEGER);
        CREATE TABLE IF NOT EXISTS closest (code TEXT, save_ms INTEGER);
        CREATE TABLE IF NOT EXISTS recent (visitor TEXT PRIMARY KEY, at INTEGER, save TEXT);
        DROP TABLE IF EXISTS feeders;
        DROP TABLE IF EXISTS bot;
        CREATE TABLE IF NOT EXISTS needs (need TEXT PRIMARY KEY, deadline INTEGER);
        CREATE TABLE IF NOT EXISTS devices (key TEXT PRIMARY KEY, at INTEGER, save TEXT);
        CREATE TABLE IF NOT EXISTS flowers (visitor TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS ips (hash TEXT, day TEXT, feeds INTEGER, PRIMARY KEY (hash, day));
      `)
      if (this.sql.exec('SELECT 1 FROM meta').toArray().length === 0) {
        // Bob is born on the first request this object ever gets
        const now = Date.now()
        const deadline = now + maxSeconds(0) * 1000
        this.sql.exec('INSERT INTO meta VALUES (1, ?, ?, NULL, 0, NULL)', now, deadline)
      }
      const { deadline, died_at, total_feeds } = this.meta()
      if (died_at !== null) return
      // staggered, so they do not all run out together
      for (const n of NEEDS) {
        const start = n.start === 1 ? deadline : Date.now() + Math.round(maxSeconds(total_feeds) * 1000 * n.start)
        this.sql.exec('INSERT OR IGNORE INTO needs VALUES (?, ?)', n.id, start)
      }
      // a deadline left over from a longer timer is cut to the current one (never pushed later)
      this.sql.exec('UPDATE needs SET deadline = MIN(deadline, ?)', Date.now() + Math.round(maxSeconds(total_feeds) * 1000))
      this.sql.exec('UPDATE meta SET deadline = (SELECT MIN(deadline) FROM needs)')
      // also moves an alarm that was set by an older version
      await this.schedule()
    })
  }

  private meta() {
    return this.sql.exec<Meta>('SELECT born_at, deadline, died_at, total_feeds, last_country FROM meta').one()
  }

  /** Marks him dead if the deadline has passed. Permanent: nothing ever clears died_at. */
  private checkDeath() {
    const { deadline, died_at } = this.meta()
    if (died_at !== null) return true
    if (canFeed(Date.now(), deadline)) return false
    this.sql.exec('UPDATE meta SET died_at = deadline WHERE died_at IS NULL')
    this.broadcast(true)
    return true
  }

  /** The next time something has to happen: the server feeds him, or with rescues off, he dies. */
  private schedule() {
    const { deadline, total_feeds } = this.meta()
    return this.ctx.storage.setAlarm(deadline - (RESCUE.on ? rescueLead(total_feeds) : 0))
  }

  /** Tops one need up, and moves his deadline to whichever now runs out first. */
  private refill(need: Need, deadline: number) {
    this.sql.exec('UPDATE needs SET deadline = ? WHERE need = ?', deadline, need)
    this.sql.exec('UPDATE meta SET deadline = (SELECT MIN(deadline) FROM needs)')
  }

  async alarm() {
    // too late is too late, even for a rescue
    if (this.checkDeath()) return
    const { deadline, total_feeds } = this.meta()
    const now = Date.now()
    if (RESCUE.on && deadline - now <= rescueLead(total_feeds, 1)) {
      const board = this.sql.exec<{ code: string; feeds: number }>('SELECT code, feeds FROM countries').toArray()
      const code = pickRescuer(Object.fromEntries(board.map((c) => [c.code, c.feeds])))
      const number = total_feeds + 1
      // counts as a feed and for the country, but not as a closest call or a shareable save
      this.ctx.storage.transactionSync(() => {
        const lowest = this.sql.exec<{ need: Need }>('SELECT need FROM needs ORDER BY deadline LIMIT 1').one().need
        this.refill(lowest, now + Math.round(maxSeconds(number) * 1000))
        this.sql.exec('UPDATE meta SET total_feeds = ?, last_country = ?', number, code)
        this.sql.exec('INSERT INTO countries VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET feeds = feeds + 1', code)
      })
      this.broadcast()
    }
    await this.schedule()
  }

  private sockets() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.READY_STATE_OPEN)
  }

  state(): State {
    this.checkDeath()
    return this.snapshot()
  }

  private snapshot(): State {
    const m = this.meta()
    return {
      now: Date.now(),
      bornAt: m.born_at,
      deadline: m.deadline,
      diedAt: m.died_at,
      totalFeeds: m.total_feeds,
      lastCountry: m.last_country,
      viewers: viewersShown(this.sockets().length, Date.now()),
      needs: Object.fromEntries(this.sql.exec<{ need: Need; deadline: number }>('SELECT need, deadline FROM needs').toArray().map((r) => [r.need, r.deadline])) as State['needs'],
      flowers: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM flowers').one().n,
      countries: this.sql.exec<{ code: string; feeds: number }>('SELECT code, feeds FROM countries ORDER BY feeds DESC, code LIMIT 10').toArray(),
      closest: this.sql.exec<{ code: string; saveMs: number }>('SELECT code, save_ms AS saveMs FROM closest ORDER BY save_ms LIMIT 5').toArray(),
    }
  }

  /** This person's last turn, while they still have to wait. Only their own cookie or pass can show it. */
  recent(visitor: string, pass: string | null = null): Save | null {
    const since = Date.now() - FEED_EVERY_MS
    const row =
      this.sql.exec<{ save: string }>('SELECT save FROM recent WHERE visitor = ? AND at > ?', visitor, since).toArray()[0] ??
      this.sql.exec<{ save: string }>('SELECT save FROM devices WHERE key = ? AND at > ?', `pass:${pass}`, since).toArray()[0]
    return row ? (JSON.parse(row.save) as Save) : null
  }

  /** A device that looks like one that just had a turn. */
  private seen(keys: string[]) {
    const since = Date.now() - FEED_EVERY_MS
    return keys.some((key) => this.sql.exec('SELECT 1 FROM devices WHERE key = ? AND at > ?', key, since).toArray().length > 0)
  }

  flowered(visitor: string) {
    return this.sql.exec('SELECT 1 FROM flowers WHERE visitor = ?', visitor).toArray().length > 0
  }

  /** One flower per visitor, only at the grave. */
  flower(visitor: string, ipHash: string) {
    if (!this.checkDeath()) return false
    if (this.flowered(visitor)) return true
    const fromIp = this.sql.exec<{ feeds: number }>("SELECT feeds FROM ips WHERE hash = ? AND day = 'flower'", ipHash).toArray()[0]?.feeds ?? 0
    if (fromIp >= LIMITS.feedsPerIp) return false
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO flowers VALUES (?)', visitor)
      this.sql.exec("INSERT INTO ips VALUES (?, 'flower', 1) ON CONFLICT (hash, day) DO UPDATE SET feeds = feeds + 1", ipHash)
    })
    this.broadcast()
    return true
  }

  async feed(visitor: string, ipHash: string, device: { keys: string[]; pass: string | null }, code: string, need: Need): Promise<FeedReply> {
    const now = Date.now()
    if (this.checkDeath()) return { ok: false, reason: 'dead', state: this.snapshot() }

    const minute = Math.floor(now / 60_000)
    const seen = this.attempts.get(ipHash)
    const count = seen?.minute === minute ? seen.count + 1 : 1
    if (this.attempts.size > 10_000) this.attempts.clear()
    this.attempts.set(ipHash, { minute, count })
    if (count > LIMITS.attemptsPerIpPerMinute) return { ok: false, reason: 'busy' }

    const already = this.recent(visitor, device.pass)
    if (already) return { ok: false, reason: 'fed', me: already, state: this.snapshot() }
    // a lookalike is refused without being shown the other turn
    if (this.seen(device.keys)) return { ok: false, reason: 'fed', state: this.snapshot() }

    const day = utcDay(now)
    // the `day` column of ips holds the number of the current waiting period
    const period = String(Math.floor(now / FEED_EVERY_MS))
    const fromIp = this.sql.exec<{ feeds: number }>('SELECT feeds FROM ips WHERE hash = ? AND day = ?', ipHash, period).toArray()[0]?.feeds ?? 0
    if (fromIp >= LIMITS.feedsPerIp) return { ok: false, reason: 'busy' }

    const m = this.meta()
    const number = m.total_feeds + 1
    const saveMs = this.sql.exec<{ deadline: number }>('SELECT deadline FROM needs WHERE need = ?', need).one().deadline - now
    const me: Save = { need, id: crypto.randomUUID(), saveMs, number, code, pct: (saveMs / (maxSeconds(m.total_feeds) * 1000)) * 100, at: now }
    const deadline = now + Math.round(maxSeconds(number) * 1000)

    this.ctx.storage.transactionSync(() => {
      this.refill(need, deadline)
      this.sql.exec('UPDATE meta SET total_feeds = ?, last_country = ?', number, code)
      for (const key of [...device.keys, `pass:${me.id}`]) this.sql.exec('INSERT OR REPLACE INTO devices VALUES (?, ?, ?)', key, now, JSON.stringify(me))
      this.sql.exec('DELETE FROM devices WHERE at <= ?', now - FEED_EVERY_MS)
      this.sql.exec('INSERT OR REPLACE INTO recent VALUES (?, ?, ?)', visitor, now, JSON.stringify(me))
      this.sql.exec('INSERT INTO ips VALUES (?, ?, 1) ON CONFLICT (hash, day) DO UPDATE SET feeds = feeds + 1', ipHash, period)
      this.sql.exec('INSERT INTO countries VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET feeds = feeds + 1', code)
      this.sql.exec('INSERT INTO closest VALUES (?, ?)', code, saveMs)
      this.sql.exec('DELETE FROM closest WHERE rowid NOT IN (SELECT rowid FROM closest ORDER BY save_ms LIMIT 5)')
      this.sql.exec('DELETE FROM recent WHERE at <= ?', now - FEED_EVERY_MS)
      this.sql.exec('DELETE FROM ips WHERE day < ?', period)
    })
    // the reply is not sent until these writes are on disk (Durable Object output gate)
    await this.schedule()

    // Waited for, so the save's share link works as soon as it is shown.
    // ponytail: if D1 is down the save still counts but its link has no preview; add a retry outbox if records matter.
    await this.env.DB.batch([
        ...HISTORY.map((q) => this.env.DB.prepare(q)),
        this.env.DB.prepare('INSERT INTO saves VALUES (?, ?, ?, ?, ?, ?)').bind(me.id, number, code, saveMs, me.pct, now),
        this.env.DB.prepare('INSERT INTO country_days VALUES (?, ?, 1) ON CONFLICT (day, country) DO UPDATE SET feeds = feeds + 1').bind(day, code),
    ]).catch((e) => console.error('D1 history write failed', e))
    this.broadcast()
    return { ok: true, me, state: this.snapshot() }
  }

  // ---- live updates ----
  async fetch(): Promise<Response> {
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    this.checkDeath()
    pair[1].send(JSON.stringify({ type: 'state', state: this.snapshot() } satisfies ServerMessage))
    this.broadcast() // viewer count changed
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    // the only thing a browser may send: "t:<its clock>", to measure the offset
    if (typeof message !== 'string' || !/^t:\d{1,15}$/.test(message)) return
    ws.send(JSON.stringify({ type: 'time', t0: Number(message.slice(2)), now: Date.now(), viewers: viewersShown(this.sockets().length, Date.now()) } satisfies ServerMessage))
  }

  webSocketClose(ws: WebSocket) {
    ws.close()
    this.broadcast()
  }

  private broadcast(now = false) {
    const send = () => {
      this.timer = null
      this.lastSent = Date.now()
      const message = JSON.stringify({ type: 'state', state: this.snapshot() } satisfies ServerMessage)
      for (const ws of this.sockets()) ws.send(message)
    }
    if (now) {
      // death goes out at once, to everyone
      if (this.timer) clearTimeout(this.timer)
      send()
    } else {
      this.timer ??= setTimeout(send, Math.max(0, this.lastSent + LIMITS.broadcastMs - Date.now()))
    }
  }
}
