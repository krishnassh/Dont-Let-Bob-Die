/** The only place the game numbers live. The server imports this file too. */
export const GAME = { baseSeconds: 3600, minSeconds: 3, halfLifeFeeds: 5000 }

export const maxSeconds = (totalFeeds: number) =>
  Math.max(GAME.minSeconds, GAME.baseSeconds * 0.5 ** (totalFeeds / GAME.halfLifeFeeds))

export const LIMITS = {
  /** high on purpose: mobile networks put many people behind one address */
  feedsPerIpPerDay: 30,
  attemptsPerIpPerMinute: 20,
  /** at most 4 state broadcasts per second */
  broadcastMs: 250,
}

/** A feed counts only if it is processed before the deadline. At the deadline itself, he is gone. */
export const canFeed = (now: number, deadline: number) => now < deadline

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10)
