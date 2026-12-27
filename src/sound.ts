let audio: AudioContext | null = null
let last = 0

/** A tiny two-note "nom nom", made in code. Call once from a click to unlock audio. */
export function nom(delay = 0) {
  if (performance.now() - last < 200) return
  last = performance.now()
  audio ??= new AudioContext()
  void audio.resume()
  for (const [at, from, to] of [[0, 260, 520], [0.14, 330, 660]]) {
    const t = audio.currentTime + delay + at
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + 0.1)
    gain.gain.setValueAtTime(0.15, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + 0.13)
  }
}
