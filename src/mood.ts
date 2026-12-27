export { moodFor, type Mood } from './moods'

export const feedBus = new EventTarget()
export const sendSnack = () => feedBus.dispatchEvent(new Event('feed'))

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
