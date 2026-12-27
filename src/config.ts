/** The only place the game numbers live. The server imports this file too. */
export const GAME = { baseSeconds: 600, minSeconds: 3, halfLifeFeeds: 5000 }

export const maxSeconds = (totalFeeds: number) =>
  Math.max(GAME.minSeconds, GAME.baseSeconds * 0.5 ** (totalFeeds / GAME.halfLifeFeeds))

/** In the last seconds the server feeds Bob itself, as a random country. Turn it off and Bob can die again. */
export const RESCUE = { on: true, minMs: 5_000, maxMs: 30_000 }

export const RESCUERS = ['AR', 'AU', 'BD', 'BR', 'CA', 'CL', 'CO', 'DE', 'EG', 'ES', 'FI', 'FR', 'GB', 'GH', 'GR', 'ID', 'IE', 'IN', 'IS', 'IT', 'JP', 'KE', 'KR', 'MA', 'MN', 'MX', 'MY', 'NG', 'NL', 'NO', 'NP', 'NZ', 'PE', 'PH', 'PK', 'PL', 'PT', 'RO', 'SE', 'TH', 'TR', 'UA', 'US', 'UY', 'VN', 'ZA']

/** How long before the deadline the server steps in: at most half of a very short timer. */
export const rescueLead = (totalFeeds: number, random = Math.random()) =>
  Math.min(RESCUE.minMs + random * (RESCUE.maxMs - RESCUE.minMs), maxSeconds(totalFeeds) * 500)

/** One person can feed him once in this long. */
export const FEED_EVERY_MS = 10 * 60_000

export const LIMITS = {
  /** high on purpose: mobile networks put many people behind one address */
  /** per FEED_EVERY_MS for feeds; in total for flowers */
  feedsPerIp: 30,
  attemptsPerIpPerMinute: 20,
  /** at most 4 state broadcasts per second */
  broadcastMs: 250,
}

/** A feed counts only if it is processed before the deadline. At the deadline itself, he is gone. */
export const canFeed = (now: number, deadline: number) => now < deadline

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10)
