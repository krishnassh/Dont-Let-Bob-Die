export type Save = { id: string; saveMs: number; number: number; code: string; pct: number; day: string }

export type State = {
  /** server time when this was made, for the clock offset */
  now: number
  bornAt: number
  deadline: number
  diedAt: number | null
  totalFeeds: number
  lastCountry: string | null
  viewers: number
  flowers: number
  /** the bot's last save, until a person feeds him again */
  bot: { at: number; saveMs: number } | null
  countries: { code: string; feeds: number }[]
  closest: { code: string; saveMs: number }[]
}

export type FeedReply =
  | { ok: true; me: Save; state: State }
  | { ok: false; reason: 'dead' | 'fed' | 'busy' | 'robot' | 'broken'; me?: Save; state?: State }

export type ServerMessage = { type: 'state'; state: State } | { type: 'time'; t0: number; now: number }
