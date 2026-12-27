import { sendSnack, type Mood } from './mood'

export default function DevPanel({ pct, mood, setPct }: { pct: number; mood: Mood; setPct: (n: number | null) => void }) {
  return (
    <details className="dev">
      <summary>dev · {mood} · {Math.round(pct)}%</summary>
      <div>
        {([['happy', 85], ['hungry', 45], ['worried', 20], ['dying', 5]] as const).map(([name, v]) => (
          <button key={name} aria-pressed={mood === name} onClick={() => setPct(v)}>{name}</button>
        ))}
        <button onClick={() => { setPct(100); sendSnack() }}>fed</button>
        <button aria-pressed={mood === 'dead'} onClick={() => setPct(0)}>dead</button>
        <button onClick={() => { for (let i = 0; i < 200; i++) setTimeout(sendSnack, i * 10) }}>flood ×200</button>
        <button onClick={() => setPct(null)}>back to live</button>
      </div>
      <input type="range" min={0} max={100} value={pct} aria-label="time left %" onChange={(e) => setPct(+e.target.value)} />
    </details>
  )
}
