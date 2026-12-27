// Bob levels up with real feeds. Colours only show while he is well: worried and dying keep their warning colours.
export const LEVELS = [
  { at: 0, name: 'Baby Bob' },
  { at: 10, name: 'Cool Bob' },
  { at: 50, name: 'Lucky Bob' },
  { at: 250, name: 'Legendary Bob' },
  { at: 1000, name: 'Mythic Bob' },
]
export const levelFor = (feeds: number) => Math.max(0, LEVELS.filter((l) => feeds >= l.at).length - 1)
