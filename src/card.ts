// Draws the share card to a PNG in the browser. Nothing is uploaded.
import font from '@fontsource/inter/files/inter-latin-800-normal.woff2?inline'
import { cardSvg } from './card-svg'
import { flagUrl } from './flags'
import type { Save } from './types'

// stands in for the flag, so the card leaves room for it
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

const load = async (svg: string) => {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  return img
}

/**
 * The flag is drawn onto the canvas by itself: some browsers paint a picture inside an SVG too late and
 * leave a gap. A size is added because Firefox will not draw an SVG that has none.
 */
async function flagImage(code: string) {
  const url = flagUrl(code)
  if (!url) return null
  const svg = await (await fetch(url)).text()
  return load(/<svg[^>]*\swidth=/.test(svg) ? svg : svg.replace('<svg ', '<svg width="640" height="480" '))
}

export async function makeCard({ saveMs, number, code, pct }: Pick<Save, 'saveMs' | 'number' | 'code' | 'pct'>): Promise<Blob> {
  const flag = await flagImage(code).catch(() => null)
  // an SVG used as an image cannot load files, so the font goes inside it
  const img = await load(cardSvg({ kind: 'save', saveMs, number, code, pct, flag: flag ? BLANK : '' }, location.host, font))
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const paint = canvas.getContext('2d')!
  paint.drawImage(img, 0, 0)
  if (flag) paint.drawImage(flag, 70, 398, 60, 45) // where card-svg.ts puts it
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'))
}
