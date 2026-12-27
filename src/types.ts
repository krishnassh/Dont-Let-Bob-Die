export type Save = { id: string; saveMs: number; number: number; code: string; pct: number; day: string }

export type State = {
  /** server time when this was made, for the clock offset */
  now: number
  bornAt: number
  deadline: number
  diedAt: number | null
  totalFeeds: number
  lastCountry: string | null
  /** set while the last feed was an automatic rescue */
  rescue: { code: string; saveMs: number } | null
  viewers: number
  flowers: number
  countries: { code: string; feeds: number }[]
  closest: { code: string; saveMs: number }[]
}

export type FeedReply =
  | { ok: true; me: Save; state: State }
  | { ok: false; reason: 'dead' | 'fed' | 'busy' | 'robot' | 'broken'; me?: Save; state?: State }

export type ServerMessage = { type: 'state'; state: State } | { type: 'time'; t0: number; now: number }
