// The 1200x630 share card, as a plain SVG string. The browser and the Worker both draw from here,
// so this file must not touch the DOM.
import { countryName } from './country'
import { span } from './format'
import { moodFor, type Mood } from './moods'
import { PALETTE } from './palette'

export type Card =
  | { kind: 'save'; saveMs: number; number: number; code: string; pct: number; flag: string }
  | { kind: 'home' }
  | { kind: 'memory'; days: number; totalFeeds: number }

const LOOK: Record<Mood, { tone: keyof typeof PALETTE; health: string; mouth: string }> = {
  happy: { tone: 'purple', health: '#6CCB78', mouth: 'M15 47q4 5 9 4' },
  hungry: { tone: 'purple', health: '#F2C53D', mouth: 'M16 50q4-2 8 2' },
  worried: { tone: 'yellow', health: '#F05A28', mouth: 'M16 52q4-5 8 1' },
  dying: { tone: 'orange', health: '#E5352B', mouth: 'M16 52q4-5 8 1' },
  dead: { tone: 'grey', health: '#8A8A93', mouth: 'M16 51h8' },
}

/** Bob in a 64x64 box, same drawing as public/bob.svg with the colours and face of a mood. */
function bob(mood: Mood) {
  const { tone, health, mouth } = LOOK[mood]
  const c = PALETTE[tone]
  const sweat = mood === 'worried' || mood === 'dying'
    ? '<path d="M7 27q4 6 0 7.5t0-7.5z" fill="#D8F0FB" stroke="#6CC5EE" stroke-width="0.8"/>' : ''
  return `<g stroke="${c.line}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">
    <path d="M32 15V8" fill="none"/><circle cx="32" cy="6" r="4.5" fill="${health}"/>
    <path d="M14 51v5q4 3 8 1v-3M42 54v3q4 2 8-1v-5" fill="${c.left}"/>
    <path d="M27 15q5-3 10 0l19 10q4 2 4 6v15q0 4-4 6L37 62q-5 3-10 0L8 52q-4-2-4-6V31q0-4 4-6z" fill="${c.top}"/>
    <path d="M32 39v23q2 0 5-1l19-9q4-2 4-6V31q0-2-1-3z" fill="${c.right}"/>
    <path d="M32 39v23q-2 0-5-1L8 52q-4-2-4-6V31q0-2 1-3z" fill="${c.left}"/>
  </g>
  <g fill="#1E1E1E"><ellipse cx="13" cy="39" rx="3.2" ry="5" transform="rotate(12 13 39)"/><ellipse cx="24" cy="45" rx="3.2" ry="5" transform="rotate(12 24 45)"/></g>
  <g fill="#fff"><circle cx="12" cy="37" r="1.2"/><circle cx="23" cy="43" r="1.2"/></g>
  <path d="${mouth}" fill="none" stroke="#1E1E1E" stroke-width="1.3" stroke-linecap="round"/>${sweat}`
}

const gravestone = () => {
  const g = PALETTE.grey
  return `<g stroke="${g.line}" stroke-width="3" stroke-linejoin="round">
    <path d="M820 470V260a105 105 0 0 1 210 0v210z" fill="${g.right}"/>
    <path d="M795 470h260l30 30h-260z" fill="${g.top}"/>
  </g>
  <text x="925" y="270" font-size="46" text-anchor="middle">R.I.P.</text>
  <text x="925" y="350" font-size="70" text-anchor="middle">BOB</text>`
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))
const num = (n: number) => n.toLocaleString('en')

function words(card: Card) {
  const p = PALETTE.purple
  const big = (text: string, y = 265, size = text.length > 9 ? 96 : 128) =>
    `<text x="66" y="${y}" font-size="${size}" letter-spacing="-4" style="fill:${p.line}">${text}</text>`
  const line = (text: string, y: number, size = 54) => `<text x="70" y="${y}" font-size="${size}">${text}</text>`
  if (card.kind === 'home') return line("Don't let", 190, 110) + big('Bob die.', 310, 110) + line('One Bob. The whole planet.', 420, 40) + line('Feed him. Keep him going.', 475, 40)
  if (card.kind === 'memory') return line('Bob is gone.', 190, 90) + big(`${num(card.days)} day${card.days === 1 ? '' : 's'}`, 325) + line(`${num(card.totalFeeds)} snacks eaten.`, 420, 40)
  const flag = card.flag && `<image x="70" y="398" width="60" height="45" href="${card.flag}"/>`
  return line('I saved Bob with', 120) + big(span(card.saveMs)) + line('left.', 335) + flag +
    `<text x="${flag ? 148 : 70}" y="433" font-size="34">${esc(countryName(card.code))}</text>` + line(`Feed #${num(card.number)}`, 495, 34)
}

export function cardSvg(card: Card, site: string, fontUrl = '') {
  const p = PALETTE.purple
  const mood = card.kind === 'save' ? moodFor(card.pct) : 'happy'
  const confetti = card.kind === 'memory' ? '' : Object.values(PALETTE).slice(0, 6)
    .flatMap((c, i) => [0, 1].map((j) => {
      const x = 720 + ((i * 163 + j * 241) % 440), y = 50 + ((i * 71 + j * 37) % 130)
      return `<rect x="${x}" y="${y}" width="18" height="12" fill="${c.line}" transform="rotate(${i * 47 + j * 80} ${x} ${y})"/>`
    }))
    .join('')
  const face = fontUrl && `@font-face{font-family:Inter;font-weight:800;src:url(${fontUrl})}`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <style>${face}text{font-family:Inter,sans-serif;font-weight:800;fill:#1E1E1E}</style>
  <rect width="1200" height="630" fill="#fff"/>
  <rect x="16" y="16" width="1168" height="598" rx="28" fill="none" stroke="${p.line}" stroke-width="4"/>
  <g stroke="${p.line}" stroke-width="3" stroke-linejoin="round">
    <path d="M935 345l215 124-215 124-215-124z" fill="${p.top}"/>
    <path d="M720 469v24l215 124v-24z" fill="${p.left}"/><path d="M1150 469v24L935 617v-24z" fill="${p.right}"/>
  </g>
  ${confetti}
  ${card.kind === 'memory' ? gravestone() : `<g transform="translate(735 130) scale(6.25)">${bob(mood)}</g>`}
  ${words(card)}
  <text x="70" y="570" font-size="30" style="fill:${p.line}">${card.kind === 'save' ? "Don't let him die. " : ''}${esc(site)}</text>
</svg>`
}
