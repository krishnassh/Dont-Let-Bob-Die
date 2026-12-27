import { needOf } from '../src/needs'
import type { FeedReply, State } from '../src/types'
import { network } from './device'
import { CLIENT_ACTIONS, track } from './telemetry'
import type { Bob } from './bob'
import { cardImage, findSave, page } from './pages'

export { Bob } from './bob'

const YEAR = 31_536_000
const encoder = new TextEncoder()

async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The visitor id from the signed cookie, or a new one with the header that sets it. */
async function visitorFrom(request: Request, secret: string) {
  const found = /(?:^|;\s*)bob=([0-9a-f-]{36})\.([\w-]+)/.exec(request.headers.get('cookie') ?? '')
  if (found) {
    const [, id, signature] = found
    const expected = await hmac(secret, `visitor:${id}`)
    if (signature.length === expected.length && crypto.subtle.timingSafeEqual(encoder.encode(signature), encoder.encode(expected))) {
      return { id, cookie: null }
    }
  }
  const id = crypto.randomUUID()
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return { id, cookie: `bob=${id}.${await hmac(secret, `visitor:${id}`)}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Lax${secure}` }
}

async function human(token: unknown, secret: string, ip: string) {
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  const body = new FormData()
  body.set('secret', secret)
  body.set('response', token)
  body.set('remoteip', ip)
  const reply = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body })
  return reply.ok && (await reply.json<{ success: boolean }>()).success === true
}

const json = (data: unknown, status = 200, cookie: string | null = null) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) } })

const isDevice = (fp: unknown): fp is string => typeof fp === 'string' && /^[0-9a-f]{64}$/.test(fp)

// polling fallback: many clients without a WebSocket share one read per second
let polled: { at: number; state: State } | null = null

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const bob = (ctx.exports.Bob as unknown as DurableObjectNamespace<Bob>).getByName('bob')
    const origin = request.headers.get('origin')
    const foreign = origin !== null && new URL(origin).host !== url.host

    const state = () => bob.state()
    if (request.method === 'GET') {
      const card = /^\/api\/card\/([\w-]+)\.png$/.exec(url.pathname)
      if (card) {
        // drawing a PNG is the expensive part, so keep the answer at the edge
        const hit = await caches.default.match(request)
        if (hit) return hit
        const image = await cardImage(card[1], url.host, env.DB, state)
        if (image.ok) ctx.waitUntil(caches.default.put(request, image.clone()))
        return image
      }
      if (url.pathname.startsWith('/api/save/')) {
        const save = await findSave(env.DB, url.pathname.slice('/api/save/'.length))
        return save ? json(save) : json({ error: 'not found' }, 404)
      }
      if (url.pathname === '/' || url.pathname === '/memory' || url.pathname.startsWith('/s/')) {
        ctx.waitUntil(track(env.DB, request, 'visit', { result: url.pathname }))
        return page(url, env.ASSETS, env.DB, state)
      }
    }

    if (url.pathname === '/api/ws') {
      if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'expected a websocket' }, 426)
      if (foreign) return json({ error: 'wrong origin' }, 403)
      return bob.fetch(request)
    }

    if (url.pathname === '/api/event' && request.method === 'POST') {
      if (foreign) return json({ error: 'wrong origin' }, 403)
      const body = await request.json<{ action?: unknown; fp?: unknown }>().catch(() => null)
      const action = CLIENT_ACTIONS.find((a) => a === body?.action)
      if (!action) return json({ error: 'unknown action' }, 400)
      ctx.waitUntil(track(env.DB, request, action, { device: isDevice(body?.fp) ? body.fp : undefined }))
      return json({ ok: true })
    }

    if (url.pathname === '/api/state' && request.method === 'GET') {
      if (!polled || Date.now() - polled.at > 1000) polled = { at: Date.now(), state: await bob.state() }
      return json({ ...polled.state, now: Date.now() })
    }

    // fail closed: without secrets nobody can feed
    if (!env.COOKIE_SECRET || !env.TURNSTILE_SECRET_KEY) return json({ ok: false, reason: 'broken' } satisfies FeedReply, 500)

    if (url.pathname === '/api/me' && request.method === 'GET') {
      const visitor = await visitorFrom(request, env.COOKIE_SECRET)
      if (visitor.cookie) return json({ me: null, flowered: false }, 200, visitor.cookie)
      return json({ me: await bob.recent(visitor.id), flowered: await bob.flowered(visitor.id) })
    }

    if (url.pathname === '/api/feed' && request.method === 'POST') {
      if (foreign) return json({ error: 'wrong origin' }, 403)
      const ip = request.headers.get('cf-connecting-ip') ?? '127.0.0.1'
      const body = await request.json<{ token?: unknown; need?: unknown; fp?: { full?: unknown; hw?: unknown; rich?: unknown }; pass?: unknown }>().catch(() => null)
      const need = needOf(body?.need)?.id
      const fp = body?.fp
      if (!need || !fp || !isDevice(fp.full) || !isDevice(fp.hw) || !(await human(body?.token, env.TURNSTILE_SECRET_KEY, ip))) {
        ctx.waitUntil(track(env.DB, request, 'care', { result: 'robot' }))
        return json({ ok: false, reason: 'robot' } satisfies FeedReply, 403)
      }

      // Tor hides everything this check relies on
      if (request.cf?.country === 'T1') {
        ctx.waitUntil(track(env.DB, request, `care:${need}`, { device: fp.full, result: 'tor' }))
        return json({ ok: false, reason: 'busy' } satisfies FeedReply, 429)
      }

      const visitor = await visitorFrom(request, env.COOKIE_SECRET)
      // used for the rate limits; the raw address is kept separately, in the telemetry table
      const ipHash = await hmac(env.COOKIE_SECRET, `ip:${new Date().toISOString().slice(0, 10)}:${network(ip)}`)
      // from Cloudflare, never from the browser. Tor and unknown become XX.
      const country = String(request.cf?.country ?? '')
      // any one of these matching means the same player, for one cooldown
      const net = network(ip)
      const names = [`browser:${net}:${fp.full}`, `machine:${net}:${fp.hw}`]
      if (isDevice(fp.rich)) names.push(`rich:${fp.rich}`)
      const keys = await Promise.all(names.map((n) => hmac(env.COOKIE_SECRET, n)))
      const [passId, signature] = typeof body.pass === 'string' ? body.pass.split('.') : []
      const own = passId && signature === (await hmac(env.COOKIE_SECRET, `pass:${passId}`)) ? passId : null
      const reply = await bob.feed(visitor.id, ipHash, { keys, pass: own }, /^[A-Z]{2}$/.test(country) ? country : 'XX', need)
      ctx.waitUntil(track(env.DB, request, `care:${need}`, { device: fp.full, visitor: visitor.id, result: reply.ok ? 'ok' : reply.reason }))
      const status = reply.ok ? 200 : reply.reason === 'dead' ? 410 : reply.reason === 'busy' ? 429 : 409
      const signed = reply.ok ? `${reply.me.id}.${await hmac(env.COOKIE_SECRET, `pass:${reply.me.id}`)}` : undefined
      return json(signed ? { ...reply, pass: signed } : reply, status, visitor.cookie)
    }

    if (url.pathname === '/api/flower' && request.method === 'POST') {
      if (foreign) return json({ error: 'wrong origin' }, 403)
      const visitor = await visitorFrom(request, env.COOKIE_SECRET)
      const ipHash = await hmac(env.COOKIE_SECRET, `flower:${request.headers.get('cf-connecting-ip') ?? '127.0.0.1'}`)
      const ok = await bob.flower(visitor.id, ipHash)
      ctx.waitUntil(track(env.DB, request, 'flower', { visitor: visitor.id, result: ok ? 'ok' : 'refused' }))
      return json({ ok }, ok ? 200 : 409, visitor.cookie)
    }

    return json({ error: 'not found' }, 404)
  },
} satisfies ExportedHandler<Cloudflare.Env>
