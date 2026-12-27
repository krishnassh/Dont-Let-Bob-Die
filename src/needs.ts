// What Bob needs. Each runs down on its own; one person can only top up one of them at a time.
export const NEEDS = [
  { id: 'food', label: 'Food', verb: 'fed him', ask: "i'm so hungry!", start: 1 },
  { id: 'water', label: 'Water', verb: 'gave him water', ask: "i'm thirsty!", start: 0.85 },
  { id: 'bath', label: 'Bath', verb: 'bathed him', ask: 'i feel stinky…', start: 0.7 },
  { id: 'play', label: 'Play', verb: 'played with him', ask: 'play with me?', start: 0.55 },
] as const

export type Need = (typeof NEEDS)[number]['id']
export const needOf = (id: unknown) => NEEDS.find((n) => n.id === id)
