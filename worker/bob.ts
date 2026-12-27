import { DurableObject } from 'cloudflare:workers'
import { canFeed, LIMITS, maxSeconds, RESCUE, rescueAt, RESCUERS, utcDay } from '../src/config'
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
        CREATE TABLE IF NOT EXISTS feeders (visitor TEXT, day TEXT, save TEXT, PRIMARY KEY (visitor, day));
        CREATE TABLE IF NOT EXISTS flowers (visitor TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS ips (hash TEXT, day TEXT, feeds INTEGER, PRIMARY KEY (hash, day));
      `)
      if (this.sql.exec('SELECT 1 FROM meta').toArray().length === 0) {
        // Bob is born on the first request this object ever gets
        const now = Date.now()
        this.sql.exec('INSERT INTO meta VALUES (1, ?, ?, NULL, 0, NULL)', now, now + maxSeconds(0) * 1000)
      }
      const { deadline, died_at, total_feeds } = this.meta()
      if (died_at !== null) return
      // a deadline left over from a longer timer is cut to the current one
      const capped = Math.min(deadline, Date.now() + Math.round(maxSeconds(total_feeds) * 1000))
      if (capped !== deadline) this.sql.exec('UPDATE meta SET deadline = ?', capped)
      // no alarm yet, or one set for the deadline itself: move it to the rescue
      const alarm = await ctx.storage.getAlarm()
      if (alarm === null || capped !== deadline || alarm >= capped) await this.scheduleRescue()
    })
  }

  private meta() {
    return this.sql.exec<Meta>('SELECT born_at, deadline, died_at, total_feeds, last_country FROM meta').one()
  }

  private scheduleRescue() {
    const { deadline, total_feeds } = this.meta()
    return this.ctx.storage.setAlarm(rescueAt(deadline, maxSeconds(total_feeds) * 1000))
  }

  /** A stranger feeds him. It counts as a feed, but not as a closest call or a shareable save. */
  private rescue() {
    const { deadline, total_feeds } = this.meta()
    const now = Date.now()
    const code = RESCUERS[Math.floor(Math.random() * RESCUERS.length)]
    const number = total_feeds + 1
    // if the alarm ran late he is still saved, shown as the closest possible call
    const saveMs = Math.max(0, deadline - now)
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE meta SET deadline = ?, total_feeds = ?, last_country = ?', now + Math.round(maxSeconds(number) * 1000), number, code)
      this.sql.exec('INSERT INTO countries VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET feeds = feeds + 1', code)
      this.ctx.storage.kv.put('rescue', { code, saveMs })
    })
    void this.scheduleRescue()
    this.broadcast()
  }

  /** Rescues him if the deadline has passed without the alarm. True only for a Bob who died before rescues existed. */
  private checkDeath() {
    const { deadline, died_at } = this.meta()
    if (died_at !== null) return true
    if (!canFeed(Date.now(), deadline)) this.rescue()
    return false
  }

  async alarm() {
    if (this.checkDeath()) return
    // an early or stale alarm just sets itself again
    if (this.meta().deadline - Date.now() > RESCUE.maxSeconds * 1000) await this.scheduleRescue()
    else this.rescue()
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
      rescue: this.ctx.storage.kv.get<NonNullable<State['rescue']>>('rescue') ?? null,
      viewers: this.sockets().length,
      flowers: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM flowers').one().n,
      countries: this.sql.exec<{ code: string; feeds: number }>('SELECT code, feeds FROM countries ORDER BY feeds DESC, code LIMIT 10').toArray(),
      closest: this.sql.exec<{ code: string; saveMs: number }>('SELECT code, save_ms AS saveMs FROM closest ORDER BY save_ms LIMIT 5').toArray(),
    }
  }

  /** What this visitor did today, if anything. */
  today(visitor: string): Save | null {
    const row = this.sql.exec<{ save: string }>('SELECT save FROM feeders WHERE visitor = ? AND day = ?', visitor, utcDay(Date.now())).toArray()[0]
    return row ? (JSON.parse(row.save) as Save) : null
  }

  flowered(visitor: string) {
    return this.sql.exec('SELECT 1 FROM flowers WHERE visitor = ?', visitor).toArray().length > 0
  }

  /** One flower per visitor, only at the grave. */
  flower(visitor: string, ipHash: string) {
    if (!this.checkDeath()) return false
    if (this.flowered(visitor)) return true
    const fromIp = this.sql.exec<{ feeds: number }>("SELECT feeds FROM ips WHERE hash = ? AND day = 'flower'", ipHash).toArray()[0]?.feeds ?? 0
    if (fromIp >= LIMITS.feedsPerIpPerDay) return false
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO flowers VALUES (?)', visitor)
      this.sql.exec("INSERT INTO ips VALUES (?, 'flower', 1) ON CONFLICT (hash, day) DO UPDATE SET feeds = feeds + 1", ipHash)
    })
    this.broadcast()
    return true
  }

  async feed(visitor: string, ipHash: string, code: string): Promise<FeedReply> {
    const now = Date.now()
    if (this.checkDeath()) return { ok: false, reason: 'dead', state: this.snapshot() }

    const minute = Math.floor(now / 60_000)
    const seen = this.attempts.get(ipHash)
    const count = seen?.minute === minute ? seen.count + 1 : 1
    if (this.attempts.size > 10_000) this.attempts.clear()
    this.attempts.set(ipHash, { minute, count })
    if (count > LIMITS.attemptsPerIpPerMinute) return { ok: false, reason: 'busy' }

    const already = this.today(visitor)
    if (already) return { ok: false, reason: 'fed', me: already, state: this.snapshot() }

    const day = utcDay(now)
    const fromIp = this.sql.exec<{ feeds: number }>('SELECT feeds FROM ips WHERE hash = ? AND day = ?', ipHash, day).toArray()[0]?.feeds ?? 0
    if (fromIp >= LIMITS.feedsPerIpPerDay) return { ok: false, reason: 'busy' }

    const m = this.meta()
    const number = m.total_feeds + 1
    const saveMs = m.deadline - now
    const me: Save = { id: crypto.randomUUID(), saveMs, number, code, pct: (saveMs / (maxSeconds(m.total_feeds) * 1000)) * 100, day }
    const deadline = now + Math.round(maxSeconds(number) * 1000)

    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE meta SET deadline = ?, total_feeds = ?, last_country = ?', deadline, number, code)
      this.ctx.storage.kv.delete('rescue')
      this.sql.exec('INSERT INTO feeders VALUES (?, ?, ?)', visitor, day, JSON.stringify(me))
      this.sql.exec('INSERT INTO ips VALUES (?, ?, 1) ON CONFLICT (hash, day) DO UPDATE SET feeds = feeds + 1', ipHash, day)
      this.sql.exec('INSERT INTO countries VALUES (?, 1) ON CONFLICT (code) DO UPDATE SET feeds = feeds + 1', code)
      this.sql.exec('INSERT INTO closest VALUES (?, ?)', code, saveMs)
      this.sql.exec('DELETE FROM closest WHERE rowid NOT IN (SELECT rowid FROM closest ORDER BY save_ms LIMIT 5)')
      this.sql.exec('DELETE FROM feeders WHERE day < ?', day)
      this.sql.exec('DELETE FROM ips WHERE day < ?', day)
    })
    // the reply is not sent until these writes are on disk (Durable Object output gate)
    await this.scheduleRescue()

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
    ws.send(JSON.stringify({ type: 'time', t0: Number(message.slice(2)), now: Date.now() } satisfies ServerMessage))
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
