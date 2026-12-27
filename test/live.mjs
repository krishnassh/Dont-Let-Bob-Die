// Checks the running server's rules. Run `npm run dev`, then `npm run test:live`.
// It feeds Bob for real, so point it at a local server only.
import assert from 'node:assert/strict'

const BASE = process.argv[2] ?? 'http://localhost:5173'
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX' // accepted only by Cloudflare's test secret
let ip = Math.floor(Math.random() * 200)
const nextIp = () => `10.${ip}.0.${1 + Math.floor(Math.random() * 250)}`

const cookie = async () => (await fetch(`${BASE}/api/me`)).headers.get('set-cookie').split(';')[0]
const hex = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '')
const newDevice = () => ({ full: hex(), hw: hex(), rich: hex() })
const feed = async (jar, from = nextIp(), token = TOKEN, fp = newDevice(), pass) => {
  const res = await fetch(`${BASE}/api/feed`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: jar, 'cf-connecting-ip': from },
    body: JSON.stringify({ token, fp, pass, need: 'food' }),
  })
  return { status: res.status, ...(await res.json()) }
}
const state = async () => (await fetch(`${BASE}/api/state`)).json()

/** A browser: a socket that keeps the newest state and works out the clock offset. */
function watcher() {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/ws`)
  const w = { offset: 0, state: null, messages: [], left: () => w.state.deadline - (Date.now() + w.offset), close: () => ws.close() }
  ws.onopen = () => ws.send(`t:${Date.now()}`)
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.type === 'time') w.offset = m.now - (m.t0 + Date.now()) / 2
    else { w.state = m.state; w.messages.push(Date.now()) }
  }
  return w
}
const png = async (key) => {
  const res = await fetch(`${BASE}/api/card/${key}.png`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  const size = bytes.length > 24 ? new DataView(bytes.buffer).getUint32(16) : 0
  return { status: res.status, type: res.headers.get('content-type'), width: size, bytes }
}
const flower = async (jar) => (await fetch(`${BASE}/api/flower`, { method: 'POST', headers: { cookie: jar, 'cf-connecting-ip': nextIp() } })).status
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const check = (name) => console.log('ok  ', name)

const a = watcher(), b = watcher()
await sleep(800)

if (a.state.diedAt) {
  assert.equal((await feed(await cookie())).status, 410)
  check('Bob is dead and stays dead: a feed is rejected')
  const jar = await cookie()
  const before = (await state()).flowers
  assert.equal(await flower(jar), 200)
  assert.equal(await flower(jar), 200)
  await sleep(1100)
  assert.equal((await state()).flowers, before + 1)
  check('one flower per visitor')
  const card = await png('memory')
  assert.deepEqual([card.status, card.width], [200, 1200])
  assert.match(await (await fetch(`${BASE}/memory`)).text(), /og:title" content="Bob is gone\./)
  check('funeral link has its own title and 1200px image')
} else if (process.argv[3] === 'rescue') {
  console.log(`waiting up to ${Math.ceil(a.left() / 1000)}s for the rescue`)
  const before = a.state.totalFeeds
  while (a.state.totalFeeds === before) await sleep(100)
  assert.equal(a.state.diedAt, null)
  assert.ok(a.state.lastCountry)
  check(`saved as ${a.state.lastCountry}`)
} else if (process.argv[3] === 'death') { // needs RESCUE.on = false
  console.log(`waiting ${Math.ceil(a.left() / 1000)}s for the deadline`)
  while (a.left() > 0) await sleep(5)
  const late = await feed(await cookie())
  assert.equal(late.status, 410)
  check('a feed at the deadline is rejected')
  await sleep(500)
  assert.ok(a.state.diedAt && b.state.diedAt)
  assert.equal(a.state.diedAt, a.state.deadline)
  check('death reached both open clients, dated at the deadline')
} else {
  assert.ok(Math.abs(a.left() - b.left()) < 300, `timers differ by ${a.left() - b.left()}ms`)
  check(`two clients agree to ${Math.abs(a.left() - b.left()).toFixed(0)}ms`)

  assert.equal((await feed(await cookie(), nextIp(), '')).status, 403)
  check('no Turnstile token, no feed')

  const jar = await cookie()
  const [home, device] = [nextIp(), newDevice()]
  const first = await feed(jar, home, TOKEN, device)
  assert.equal((await feed(await cookie(), home, TOKEN, device)).status, 409)
  check('a private window on the same device does not get a second turn')
  const other = newDevice()
  assert.equal((await feed(await cookie(), home, TOKEN, { ...other, hw: device.hw })).status, 409)
  check('nor does another browser on the same machine and network')
  assert.equal((await feed(await cookie(), nextIp(), TOKEN, { ...other, rich: device.rich })).status, 409)
  check('nor does the same computer on another network')
  assert.equal((await feed(await cookie(), nextIp(), TOKEN, newDevice(), first.pass)).status, 409)
  check('nor does a browser still holding its pass, whatever else it changed')
  assert.equal(first.status, 200)
  assert.ok(first.me.saveMs > 0)
  assert.equal((await feed(jar)).status, 409)
  const card = await png(first.me.id)
  assert.deepEqual([card.status, card.type, card.width], [200, 'image/png', 1200])
  if (process.env.CARD_OUT) (await import('node:fs')).writeFileSync(process.env.CARD_OUT, card.bytes)
  const html = await (await fetch(`${BASE}/s/${first.me.id}`)).text()
  assert.match(html, new RegExp(`og:image" content="[^"]+/api/card/${first.me.id}\\.png"`))
  assert.match(html, /twitter:card" content="summary_large_image"/)
  assert.match(html, /<div id="root">/)
  assert.equal((await png(crypto.randomUUID())).status, 404)
  assert.equal((await png('memory')).status, 404)
  assert.equal(await flower(jar), 409)
  check('each save has its own page and preview image; no flowers while he lives')
  check(`second feed within 10 minutes is rejected (saved with ${(first.me.saveMs / 1000).toFixed(1)}s)`)

  const before = (await (async () => { await sleep(1100); return state() })()).totalFeeds
  const same = await cookie()
  const race = await Promise.all(Array.from({ length: 8 }, () => feed(same)))
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409, 409, 409])
  check('8 simultaneous feeds from one visitor: exactly one counts')

  const jars = await Promise.all(Array.from({ length: 12 }, cookie))
  const many = await Promise.all(jars.map((j) => feed(j)))
  const numbers = many.map((r) => r.me.number).sort((x, y) => x - y)
  assert.deepEqual(numbers, Array.from({ length: 12 }, (_, i) => before + 2 + i))
  check('12 simultaneous visitors: 12 distinct feed numbers, none lost')

  const shared = `10.${ip}.9.9`
  const results = []
  for (let i = 0; i < 22; i++) results.push((await feed(await cookie(), shared)).status)
  assert.equal(results[9], 200)
  assert.equal(results.at(-1), 429)
  check('many people can share an address, but not without limit')

  const from = a.messages.length
  for (let i = 0; i < 20; i++) await feed(await cookie())
  await sleep(400)
  const times = a.messages.slice(from)
  const gaps = times.slice(1).map((t, i) => t - times[i])
  assert.ok(Math.min(...gaps) > 200, `broadcasts ${Math.min(...gaps)}ms apart`)
  assert.equal(a.state.deadline, (await state()).deadline)
  check(`20 feeds became ${times.length} broadcasts, never more than 4 a second`)

  const forged = await feed(`bob=${crypto.randomUUID()}.forged`, `10.${ip}.7.7`)
  assert.equal(forged.status, 200)
  check('a forged cookie is ignored and replaced')
}
a.close()
b.close()
process.exit(0)
