// Invisible unless Cloudflare wants the visitor to prove something.
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string
      execute: (id: string) => void
      reset: (id: string) => void
    }
  }
}

// Cloudflare's public "always passes" test key is used in development only
const SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? '1x00000000000000000000AA' : '')

let widget: Promise<string> | null = null
let settle: { done: (token: string) => void; fail: (e: Error) => void } | null = null

export function prepareTurnstile() {
  widget ??= new Promise<string>((ready, fail) => {
    if (!SITE_KEY) return fail(new Error('no Turnstile site key'))
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onerror = () => { widget = null; script.remove(); fail(new Error('Turnstile did not load')) }
    script.onload = () => {
      const box = document.body.appendChild(document.createElement('div'))
      box.className = 'turnstile'
      ready(window.turnstile!.render(box, {
        sitekey: SITE_KEY,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: (token: string) => settle?.done(token),
        'error-callback': () => settle?.fail(new Error('Turnstile failed')),
      }))
    }
    document.head.appendChild(script)
  })
  return widget
}

export async function turnstileToken() {
  const id = await prepareTurnstile()
  return new Promise<string>((done, fail) => {
    const timeout = setTimeout(() => fail(new Error('Turnstile timed out')), 60_000)
    settle = { done: (t) => { clearTimeout(timeout); done(t) }, fail: (e) => { clearTimeout(timeout); fail(e) } }
    window.turnstile!.reset(id) // a token works once
    window.turnstile!.execute(id)
  })
}
