// The browser's view of the one Bob. The server decides everything; this only draws the countdown in between.
import { useCallback, useEffect, useRef, useState } from 'react'
import { FEED_EVERY_MS, maxSeconds } from './config'
import { fingerprint, keepPass, pass } from './fingerprint'
import { moodFor, sendSnack } from './mood'
import type { Need } from './needs'
import { prepareTurnstile, turnstileToken } from './turnstile'
import type { FeedReply, Save, ServerMessage, State } from './types'

const PROBLEMS = {
  dead: 'Too late. Bob is gone.',
  fed: 'You can’t help again yet. Ask a friend!',
  busy: 'Too many feeds from your network. Try later.',
  robot: 'Are you a robot? Please try again.',
  broken: 'Bob cannot eat right now. Try again soon.',
}

export function useGame() {
  const [state, setState] = useState<State | null>(null)
  const [me, setMe] = useState<Save | null>(null)
  const [now, setNow] = useState(Date.now)
  const [preview, setPct] = useState<number | null>(null) // dev panel only: changes the picture, never the game
  const [feeding, setFeeding] = useState<Need | null>(null) // the turn being sent
  const [problem, setProblem] = useState('')
  const [flowered, setFlowered] = useState(false)
  const [flowering, setFlowering] = useState(false)
  const offset = useRef(0) // server clock minus browser clock
  const latest = useRef<State | null>(null)
  const myFeedInFlight = useRef(false)

  /** Take a newer state, and send one snack for each feed by someone else. */
  const apply = useCallback((next: State) => {
    const before = latest.current
    if (before && (next.totalFeeds < before.totalFeeds || (before.diedAt && !next.diedAt))) return // older news
    if (before) {
      let others = next.totalFeeds - before.totalFeeds
      if (others > 0 && myFeedInFlight.current) others--
      for (let i = 0; i < Math.min(others, 10); i++) sendSnack()
    }
    latest.current = next
    setState(next)
  }, [])

  useEffect(() => {
    let ws: WebSocket
    let closed = false
    let retry: ReturnType<typeof setTimeout>
    let poll: ReturnType<typeof setInterval> | undefined
    let tries = 0
    let beat: ReturnType<typeof setInterval>

    const connect = () => {
      let best = Infinity // round trip of the best clock sample on this connection
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`)
      const ping = () => ws.readyState === WebSocket.OPEN && ws.send(`t:${Date.now()}`)
      ws.onopen = () => {
        tries = 0
        clearInterval(poll)
        poll = undefined
        for (const delay of [0, 300, 900]) setTimeout(ping, delay)
        clearInterval(beat)
        beat = setInterval(ping, 5000) // also brings the watching number
      }
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data as string) as ServerMessage
        if (message.type === 'time') {
          if (latest.current) {
            latest.current = { ...latest.current, viewers: message.viewers }
            setState(latest.current)
          }
          const trip = Date.now() - message.t0
          if (trip < best) {
            best = trip
            offset.current = message.now - (message.t0 + trip / 2)
          }
        } else {
          if (best === Infinity) offset.current = message.state.now - Date.now() // rough, until a sample arrives
          apply(message.state)
        }
      }
      ws.onclose = () => {
        if (closed) return
        poll ??= setInterval(pollOnce, 3000)
        retry = setTimeout(connect, Math.min(10_000, 500 * 2 ** tries++) * (0.5 + Math.random()))
      }
    }
    const pollOnce = async () => {
      const t0 = Date.now()
      const reply = await fetch('/api/state').catch(() => null)
      if (!reply?.ok) return
      const next = (await reply.json()) as State
      offset.current = next.now - (t0 + Date.now()) / 2
      apply(next)
    }
    connect()
    return () => {
      closed = true
      clearTimeout(retry)
      clearInterval(poll)
      clearInterval(beat)
      ws.close()
    }
  }, [apply])

  useEffect(() => {
    // did this visitor feed him a moment ago?
    void fetch('/api/me').then((r) => r.json() as Promise<{ me: Save | null; flowered: boolean }>).then((r) => { setMe(r.me); setFlowered(r.flowered) }).catch(() => {})
    void prepareTurnstile().catch(() => {})
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [])

  const feed = useCallback(async (need: Need) => {
    setFeeding(need)
    setProblem('')
    try {
      const token = await turnstileToken()
      myFeedInFlight.current = true
      const response = await fetch('/api/feed', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, need, fp: await fingerprint(), pass: pass() }) })
      const reply = (await response.json()) as FeedReply
      if (reply.ok && reply.pass) keepPass(reply.pass)
      if (reply.ok) {
        setPct(null)
        setMe(reply.me)
        sendSnack()
        apply(reply.state)
      } else {
        if (reply.me) setMe(reply.me)
        if (reply.state) apply(reply.state)
        setProblem(PROBLEMS[reply.reason] ?? PROBLEMS.broken)
      }
    } catch {
      setProblem(PROBLEMS.broken)
    } finally {
      myFeedInFlight.current = false
      setFeeding(null)
    }
  }, [apply])

  const leaveFlower = useCallback(async () => {
    setFlowering(true)
    const reply = await fetch('/api/flower', { method: 'POST' }).catch(() => null)
    setFlowering(false)
    if (reply?.ok) setFlowered(true)
  }, [])

  const left = state ? Math.max(0, state.deadline - (now + offset.current)) : null
  const maxMs = maxSeconds(state?.totalFeeds ?? 0) * 1000
  const pct = preview ?? (state && left !== null ? Math.min(100, (left / maxMs) * 100) : 100)
  // only the server can say he is dead; at 0.0 we wait for its word
  const mood = preview !== null ? moodFor(preview) : state?.diedAt ? 'dead' : moodFor(Math.max(pct, 0.1))

  return { state, left: preview !== null ? (maxMs * preview) / 100 : left, maxMs, pct, mood, now: now + offset.current, me: me && now + offset.current - me.at < FEED_EVERY_MS ? me : null, feed, feeding, problem, flowered, flowering, leaveFlower, setPct }
}
