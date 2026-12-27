export type Mood = 'happy' | 'hungry' | 'worried' | 'dying' | 'dead'

/** pct = share of the current maximum time still left, 0..100 */
export const moodFor = (pct: number): Mood =>
  pct <= 0 ? 'dead' : pct < 10 ? 'dying' : pct < 30 ? 'worried' : pct <= 60 ? 'hungry' : 'happy'
