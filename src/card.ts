// Draws the share card to a PNG in the browser. Nothing is uploaded.
import font from '@fontsource/inter/files/inter-latin-800-normal.woff2?inline'
import { cardSvg } from './card-svg'
import { flagUrl } from './flags'
import type { Save } from './types'

const dataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob()
  return new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

export async function makeCard({ saveMs, number, code, pct }: Pick<Save, 'saveMs' | 'number' | 'code' | 'pct'>): Promise<Blob> {
  // an SVG used as an image cannot load files, so the flag and font go inside it
  const flag = flagUrl(code) ? await dataUrl(flagUrl(code)) : ''
  const svg = cardSvg({ kind: 'save', saveMs, number, code, pct, flag }, location.host, font)
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  canvas.getContext('2d')!.drawImage(img, 0, 0)
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'))
}
