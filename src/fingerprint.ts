// A device fingerprint, so a private window is still the same person. Only traits that stay the same in
// private mode: canvas and audio are left out because some browsers add noise to them there.
let cached: Promise<string> | null = null

function gpu() {
  const gl = document.createElement('canvas').getContext('webgl')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}

export const fingerprint = () =>
  (cached ??= (async () => {
    const n = navigator as Navigator & { deviceMemory?: number }
    const traits = [n.userAgent, n.languages.join(), Intl.DateTimeFormat().resolvedOptions().timeZone, screen.width, screen.height, screen.colorDepth, devicePixelRatio, n.hardwareConcurrency, n.deviceMemory, n.maxTouchPoints, gpu()]
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(traits.join('|')))
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  })())

/** Tell the server about something done on the page. */
export function report(action: string) {
  void fingerprint()
    .then((fp) => fetch('/api/event', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, fp }) }))
    .catch(() => {})
}
