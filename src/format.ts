const pad = (n: number) => String(n).padStart(2, '0')

/** Countdown text. One decimal under 10s, rounded down so it never claims time that is not there. */
export function clock(ms: number) {
  if (ms <= 0) return '0.0'
  if (ms < 10_000) return (Math.floor(ms / 100) / 10).toFixed(1)
  const s = Math.ceil(ms / 1000)
  if (s < 60) return `0:${pad(s)}`
  if (s < 3600) return `${Math.floor(s / 60)}:${pad(s % 60)}`
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

/** "4.2 seconds" or "2m 31s" */
export function span(ms: number) {
  if (ms < 60_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)} seconds`
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}m ${pad(s % 60)}s`
}

export const msToNextUtcDay = (now: number) => 86_400_000 - (now % 86_400_000)
