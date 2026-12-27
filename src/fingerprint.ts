// Three fingerprints of one device, so a private window, another browser or another network is still
// the same player. The server only remembers them for one cooldown.
export type Fingerprint = {
  /** this browser: stays the same in a private window */
  full: string
  /** this machine: stays the same in another browser */
  hw: string
  /** drawing, sound and fonts: distinct enough to follow a computer to another network */
  rich: string | null
}

const sha = async (parts: unknown[]) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

function graphics() {
  const gl = document.createElement('canvas').getContext('webgl')
  if (!gl) return []
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const out = [
    info && gl.getParameter(info.UNMASKED_VENDOR_WEBGL),
    info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    gl.getSupportedExtensions(),
    ...[gl.MAX_TEXTURE_SIZE, gl.MAX_VIEWPORT_DIMS, gl.MAX_VERTEX_ATTRIBS, gl.ALIASED_LINE_WIDTH_RANGE].map((p) => String(gl.getParameter(p))),
  ]
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return out
}

function drawing() {
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 60
  const c = canvas.getContext('2d')
  if (!c) return ''
  c.fillStyle = '#f60'
  c.fillRect(100, 1, 62, 20)
  c.font = '15px Arial'
  c.fillStyle = '#069'
  c.fillText("Don't let Bob die 🍪 ~!@#", 2, 30)
  c.globalCompositeOperation = 'multiply'
  c.fillStyle = 'rgba(102,204,0,0.7)'
  c.arc(50, 30, 25, 0, Math.PI * 2)
  c.fill()
  return canvas.toDataURL()
}

async function sound() {
  try {
    const audio = new OfflineAudioContext(1, 5000, 44100)
    const osc = audio.createOscillator()
    const squeeze = audio.createDynamicsCompressor()
    osc.type = 'triangle'
    osc.frequency.value = 10000
    osc.connect(squeeze).connect(audio.destination)
    osc.start()
    const samples = (await audio.startRendering()).getChannelData(0)
    return samples.slice(4500).reduce((sum, v) => sum + Math.abs(v), 0)
  } catch {
    return 0
  }
}

/** Which common fonts are installed: text changes width when the font exists. */
function fonts() {
  const c = document.createElement('canvas').getContext('2d')!
  const width = (font: string) => ((c.font = `72px ${font}`), c.measureText('mmmmmmmmlli').width)
  const plain = width('monospace')
  return ['Arial', 'Calibri', 'Cambria', 'Consolas', 'Comic Sans MS', 'Courier New', 'DejaVu Sans', 'Fira Code', 'Georgia', 'Helvetica Neue', 'Liberation Sans', 'Menlo', 'Monaco', 'Noto Sans', 'Roboto', 'Segoe UI', 'Ubuntu', 'Verdana'].filter((f) => width(`'${f}', monospace`) !== plain)
}

let cached: Promise<Fingerprint> | null = null
export const fingerprint = () =>
  (cached ??= (async () => {
    const n = navigator as Navigator & { deviceMemory?: number }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const size = [screen.width, screen.height].sort((a, b) => a - b) // the same when a phone is turned
    const basics = [n.userAgent, n.languages, zone, size, screen.colorDepth, n.hardwareConcurrency, n.deviceMemory, n.maxTouchPoints]
    const gpu = graphics()
    return {
      full: await sha([...basics, gpu[1]]),
      hw: await sha([n.platform, zone, size, n.hardwareConcurrency, n.maxTouchPoints]),
      // phones of one model look identical, so this one is only for computers without touch
      rich: n.maxTouchPoints ? null : await sha([...basics, devicePixelRatio, gpu, drawing(), await sound(), fonts()]),
    }
  })())

const PASS = 'bob-pass'
/** The server's signed note that this browser just had a turn. Outlives cleared cookies. */
export const pass = () => localStorage.getItem(PASS)
export const keepPass = (value: string) => localStorage.setItem(PASS, value)

/** Tell the server about something done on the page. */
export function report(action: string) {
  void fingerprint()
    .then(({ full }) => fetch('/api/event', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, fp: full }) }))
    .catch(() => {})
}
