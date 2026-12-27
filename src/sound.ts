// All of Bob's noises, made in code. Browsers stay silent until the visitor first touches the page.
import type { Need } from './needs'

let audio: AudioContext | null = null
let muted = localStorage.getItem('bob-sound') === 'off'

export const soundOn = () => !muted
export function setSound(on: boolean) {
  muted = !on
  localStorage.setItem('bob-sound', on ? 'on' : 'off')
}

/** Call from a tap or key press. */
export function unlock() {
  audio ??= new AudioContext()
  void audio.resume()
}

/** One soft note sliding from one pitch to another. */
function note(at: number, from: number, to: number, length: number, type: OscillatorType = 'sine', volume = 0.14) {
  if (muted || !audio || audio.state !== 'running') return
  const t = audio.currentTime + at
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(0.001, t)
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.001, t + length)
  osc.connect(gain).connect(audio.destination)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

export const squish = () => note(0, 620, 210, 0.16)
export const boing = () => {
  note(0, 200, 720, 0.12)
  note(0.11, 720, 360, 0.14)
}
export const giggle = () => [0, 1, 2, 3].forEach((i) => note(i * 0.08, 700 + i * 60, 1050 + i * 60, 0.06, 'triangle'))

let lastNom = 0
export function nom(delay = 0) {
  if (performance.now() - lastNom < 200) return
  lastNom = performance.now()
  note(delay, 260, 520, 0.12)
  note(delay + 0.14, 330, 660, 0.12)
}

export const care: Record<Need, () => void> = {
  food: () => nom(),
  water: () => [0, 1, 2].forEach((i) => note(i * 0.12, 300 + i * 40, 880 + i * 60, 0.09)),
  bath: () => Array.from({ length: 9 }, (_, i) => note(i * 0.06 + Math.random() * 0.03, 900 + Math.random() * 700, 1900, 0.05, 'sine', 0.08)),
  play: () => {
    boing()
    note(0.3, 660, 990, 0.1, 'triangle')
    note(0.42, 880, 1320, 0.16, 'triangle')
  },
}

/** Baby-talk for a speech bubble: one blip for every few letters, lower and slower when he is unhappy. */
export function babble(text: string, sad: boolean) {
  const count = Math.min(9, Math.max(2, Math.round(text.length / 3)))
  for (let i = 0; i < count; i++) {
    const pitch = (sad ? 330 : 560) + Math.random() * (sad ? 90 : 320) - (sad ? i * 8 : 0)
    note(0.1 + i * (sad ? 0.13 : 0.085), pitch, pitch * (0.85 + Math.random() * 0.4), sad ? 0.11 : 0.07, 'triangle', 0.11)
  }
}
