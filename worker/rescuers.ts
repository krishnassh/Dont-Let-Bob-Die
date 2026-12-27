import { RESCUERS } from '../src/config.ts'

const BASE: Record<string, number> = { US: 20, DE: 16 }
/** How much a country can gain from already being on the board. Small enough that US and Germany stay ahead. */
const BOOST = 8

/** A country picked before is more likely to be picked again. */
export function pickRescuer(feeds: Record<string, number>, random = Math.random()) {
  const weights = RESCUERS.map((code) => (BASE[code] ?? 1) + Math.min(BOOST, feeds[code] ?? 0))
  let left = random * weights.reduce((a, b) => a + b, 0)
  return RESCUERS[weights.findIndex((w) => (left -= w) < 0)] ?? 'US'
}
