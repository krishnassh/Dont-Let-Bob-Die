// The "watching" number: a slowly drifting 9 to 40, replaced by the real count when that is higher.
const STEP_MS = 20_000
const roll = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/** Worked out from the clock, so everyone sees the same number and nothing has to be stored. */
export function viewersShown(real: number, now: number) {
  const i = Math.floor(now / STEP_MS)
  const u = (now % STEP_MS) / STEP_MS
  const padded = Math.round(9 + 31 * (roll(i) * (1 - u) + roll(i + 1) * u))
  return Math.max(real, padded)
}
