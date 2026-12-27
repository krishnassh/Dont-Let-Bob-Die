// Link previews: one URL per save (and one for the funeral), each with its own image.
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import wasm from '@resvg/resvg-wasm/index_bg.wasm'
import { cardSvg, type Card } from '../src/card-svg'
import { countryName } from '../src/country'
import { span } from '../src/format'
import type { State } from '../src/types'
import font from './inter-800.bin'

const flags = import.meta.glob('/node_modules/flag-icons/flags/4x3/??.svg', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>

type Row = { saveMs: number; number: number; code: string; pct: number }

export async function findSave(db: D1Database, id: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  // the table does not exist until the first feed
  return db.prepare('SELECT save_ms AS saveMs, feed_number AS number, country AS code, pct FROM saves WHERE id = ?').bind(id).first<Row>().catch(() => null)
}

const lifeOf = (state: State) => ({ days: Math.floor(((state.diedAt ?? Date.now()) - state.bornAt) / 86_400_000), totalFeeds: state.totalFeeds })

let ready: Promise<void> | null = null

async function png(svg: string) {
  ready ??= initWasm(wasm)
  await ready
  const renderer = new Resvg(svg, { font: { fontBuffers: [new Uint8Array(font)], defaultFontFamily: 'Inter', loadSystemFonts: false } })
  const image = renderer.render()
  const bytes = image.asPng()
  image.free()
  renderer.free()
  return bytes
}

/** GET /api/card/<save id | home | memory>.png */
export async function cardImage(key: string, host: string, db: D1Database, state: () => Promise<State>) {
  let card: Card
  if (key === 'home') card = { kind: 'home' }
  else if (key === 'memory') {
    const now = await state()
    if (!now.diedAt) return new Response('Bob is alive', { status: 404 })
    card = { kind: 'memory', ...lifeOf(now) }
  } else {
    const row = await findSave(db, key)
    if (!row) return new Response('not found', { status: 404 })
    const svg = await flags[`/node_modules/flag-icons/flags/4x3/${row.code.toLowerCase()}.svg`]?.()
    const flag = svg ? `data:image/svg+xml;base64,${btoa(String.fromCharCode(...new TextEncoder().encode(svg)))}` : ''
    card = { kind: 'save', ...row, flag }
  }
  // a save never changes; the home card can
  const cache = key === 'home' ? 'public, max-age=3600' : 'public, max-age=31536000, immutable'
  return new Response(await png(cardSvg(card, host)), { headers: { 'content-type': 'image/png', 'cache-control': cache } })
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** The React app, with the preview tags that X and others read without running any script. */
export async function page(url: URL, assets: Fetcher, db: D1Database, state: () => Promise<State>) {
  let key = 'home'
  let title = "Don't let Bob die."
  let description = 'One tiny creature, shared by the whole planet. Feed him before a stranger has to.'
  const now = await state()
  if (now.diedAt) {
    key = 'memory'
    title = 'Bob is gone.'
    description = `He ate ${lifeOf(now).totalFeeds.toLocaleString('en')} snacks. Leave him a flower.`
  }
  const saveId = url.pathname.startsWith('/s/') ? url.pathname.slice(3) : ''
  const row = saveId ? await findSave(db, saveId) : null
  if (row) {
    key = saveId
    title = `I saved Bob with ${span(row.saveMs)} left.`
    description = `Feed #${row.number.toLocaleString('en')} from ${countryName(row.code)}. Don't let him die.`
  }
  const tags = Object.entries({
    'og:type': 'website',
    'og:title': title,
    'og:description': description,
    'og:url': url.origin + url.pathname,
    'og:image': `${url.origin}/api/card/${key}.png`,
    'og:image:width': '1200',
    'og:image:height': '630',
    'twitter:card': 'summary_large_image',
  })
    .map(([name, value]) => `<meta ${name.startsWith('og:') ? 'property' : 'name'}="${name}" content="${attr(value)}">`)
    .join('')
  const shell = await assets.fetch(new URL('/', url))
  return new HTMLRewriter().on('head', { element: (head) => void head.append(tags, { html: true }) }).transform(shell)
}
