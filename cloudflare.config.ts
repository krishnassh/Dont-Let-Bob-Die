import { bindings, defineConfig, exports, triggers } from 'cf/config'
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' }

// `--mode staging` is a separate Worker with its own Bob, so testing online never touches the real one.
export default defineConfig(({ mode }) => {
  const staging = mode === 'staging'
  const name = staging ? 'dont-let-bob-die-staging' : 'dont-let-bob-die'
  return {
    worker: {
      name,
      entrypoint,
      compatibilityDate: '2026-12-01',
      domains: staging ? [] : ['feedbob.enterprised.dev'],
      // enterprised-app routes *.enterprised.dev/* and */* on this zone; this narrower route wins over both
      triggers: staging ? [] : [triggers.fetch({ pattern: 'feedbob.enterprised.dev/*', zone: 'enterprised.dev' })],
      // these paths run the Worker (live API and link previews); everything else is the built React app
      assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/', '/memory', '/s/*', '/api/*'] },
      exports: { Bob: exports.durableObject({ storage: 'sqlite' }) },
      env: {
        ASSETS: bindings.assets(),
        DB: bindings.d1({ name }),
        COOKIE_SECRET: bindings.secret(),
        TURNSTILE_SECRET_KEY: bindings.secret(),
      },
    },
  }
})
