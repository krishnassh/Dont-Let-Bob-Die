/** The only place the game numbers live. The server imports this file too. */
export const GAME = { baseSeconds: 600, minSeconds: 3, halfLifeFeeds: 5000 }

export const maxSeconds = (totalFeeds: number) =>
  Math.max(GAME.minSeconds, GAME.baseSeconds * 0.5 ** (totalFeeds / GAME.halfLifeFeeds))

export const LIMITS = {
  /** high on purpose: mobile networks put many people behind one address */
  feedsPerIpPerDay: 30,
  attemptsPerIpPerMinute: 20,
  /** at most 4 state broadcasts per second */
  broadcastMs: 250,
}

/** If nobody feeds him, a stranger does, with a random time in this range left. */
export const RESCUE = { minSeconds: 5, maxSeconds: 30 }

/** Where the rescuers come from. */
export const RESCUERS = ['AR', 'AU', 'BD', 'BR', 'CA', 'CL', 'CO', 'DE', 'EG', 'ES', 'FI', 'FR', 'GB', 'GH', 'GR', 'ID', 'IE', 'IN', 'IS', 'IT', 'JP', 'KE', 'KR', 'MA', 'MN', 'MX', 'MY', 'NG', 'NL', 'NO', 'NP', 'NZ', 'PE', 'PH', 'PK', 'PL', 'PT', 'RO', 'SE', 'TH', 'TR', 'UA', 'US', 'UY', 'VN', 'ZA']

/** When the stranger steps in. Very short timers (under a minute) are rescued at half time or later. */
export const rescueAt = (deadline: number, maxMs: number, random = Math.random()) =>
  deadline - Math.min(maxMs / 2, (RESCUE.minSeconds + random * (RESCUE.maxSeconds - RESCUE.minSeconds)) * 1000)

/** A feed counts only if it is processed before the deadline. At the deadline itself, he is gone. */
export const canFeed = (now: number, deadline: number) => now < deadline

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10)
