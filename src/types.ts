import type { Need } from './needs'

export type Save = { need: Need; id: string; saveMs: number; number: number; code: string; pct: number; at: number }

export type State = {
  /** server time when this was made, for the clock offset */
  now: number
  bornAt: number
  /** the first of the needs to run out */
  deadline: number
  needs: Record<Need, number>
  diedAt: number | null
  totalFeeds: number
  lastCountry: string | null
  viewers: number
  flowers: number
  countries: { code: string; feeds: number }[]
  closest: { code: string; saveMs: number }[]
}

export type FeedReply =
  | { ok: true; me: Save; state: State; pass?: string }
  | { ok: false; reason: 'dead' | 'fed' | 'busy' | 'robot' | 'broken'; me?: Save; state?: State }

export type ServerMessage = { type: 'state'; state: State } | { type: 'time'; t0: number; now: number; viewers: number }
