# Don't Let Bob Die

One shared creature with four needs (food, water, bath, play), each running down on its own. Anyone can feed him once every 10 minutes. The timer starts at 10 minutes. With 5 to 30 seconds left, the server feeds him as a random country; the site does not say these saves are automatic. With `RESCUE.on = false` in `src/config.ts`, he dies for good when the timer hits zero.

Live: https://feedbob.enterprised.dev

## Run it

Needs Node 22.18 or later.

```sh
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

This gives you your own local Bob. In development there is a panel to preview his moods, and `?feeds=300` previews a level.

## Check your change

```sh
npm run build
npm test
npm run test:live   # server rules, with `npm run dev` running
```

## Where things are

| Path | What |
| --- | --- |
| `src/` | The page and the 3D scene. `Bob.tsx` draws Bob, `config.ts` holds the game rules, `levels.ts` his levels |
| `worker/` | The server. `bob.ts` is the Durable Object that owns the timer |
| `test/` | Rule tests |
| `cloudflare.config.ts` | Hosting |

## Contribute

Work on a branch and open a pull request into `main`.

Merging does not deploy. `npm run deploy` publishes the **live** Bob and needs access to the Cloudflare account.

## What is collected

Every visit and action is written to the `events` table in D1 with the raw IP address, a device fingerprint, the visitor cookie id, country and browser. Nothing deletes it. For the 10 minute cooldown a player is matched by cookie, a signed pass in the browser, and fingerprints (`src/fingerprint.ts`); those matching keys are dropped after the cooldown. The "watching" number is padded to 9 to 40 (`worker/viewers.ts`).
