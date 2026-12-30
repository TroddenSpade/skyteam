# Sky Team — Cockpit Co-op

A fan-made, installable PWA adaptation of the two-player board game **Sky Team**. Two pilots land an airliner at Montréal-Trudeau (YUL) over seven rounds without ever telling each other the numbers on their dice.

- **Play online** — create a flight, share a 5-character code or invite link, and fly from two devices. Cloudflare Workers + Durable Objects keep the game authoritative and hide each pilot's unplaced dice from the other.
- **Pass & play** — share one device behind a privacy curtain that hides the cockpit between rolls and turns. Works offline once installed.
- **Always landscape** — the interface is a fixed 1280×640 cockpit scaled to fit any screen; on portrait phones the whole app rotates 90° so the Pilot dock stays on the far left and the Co-pilot dock on the far right.

Live site: [skyteam.parsasam.ir](https://skyteam.parsasam.ir) · API: `https://skyteam-api.parsasam.ir`

> Fan-made adaptation for personal play. Not affiliated with Scorpion Masqué. Sky Team was designed by Luc Rémond and published by Scorpion Masqué. Rules follow the official manual.

## Features

- Complete rules engine (`src/shared/engine.ts`) shared by the browser and the Worker, with 37 Vitest unit tests.
- Blind-placement turn order: every round both pilots roll four dice and take turns placing one die per turn; Axis tilt carries over between rounds, and gear, flaps, brakes, radios, coffee and the approach track follow the manual.
- Draft/reroll tokens at 6,000 ft and 2,000 ft, coffee from the three shared Concentration spaces, and the four-point landing checklist.
- Online rooms with server-side redaction (unplaced opponent dice are sent as hidden backs), reconnect with a per-seat token saved in `localStorage`, presence indicators, 24-hour idle expiry, and a two-pilot rematch vote.
- PWA: web manifest, generated icons, Workbox service worker with prompt-based updates, install button (plus an iOS "Add to Home Screen" hint), and offline app shell.
- Synthesised sound effects with a mute toggle, in-game rules reference, flight log, and keyboard-friendly modals.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19 + TypeScript, Vite 7, `lucide-react`, `@fontsource-variable` fonts |
| Styles | Hand-written CSS split into `src/styles/{base,game,board,home,online,modals}.css` |
| Rules | Pure TypeScript reducer in `src/shared/` |
| Online | Cloudflare Worker + Durable Object (`GameRoom`) with WebSockets and SQLite storage |
| PWA | `vite-plugin-pwa` (generateSW, prompt update) |
| Tests | Vitest (rules engine + redaction), `scripts/worker-smoke.mjs` (end-to-end Worker protocol) |

## Project layout

```
src/
  shared/       rules engine, board definitions, protocol types, redaction
  components/   Home, Online/Lobby, GameScreen, Board, docks, overlays, PWA prompts
  hooks/        local hotseat state, online WebSocket client, install prompt
  lib/          runtime config, sounds, rule hints
  styles/       base / game / board / home / online / modals CSS
  tests/        Vitest suite for the engine
worker/         Cloudflare Worker entry, GameRoom Durable Object, CORS/env
scripts/        icon generator, Worker smoke test
public/         CNAME, icons, favicon, runtime config.js, robots.txt
```

## Local development

Requirements: Node 20+ (Node 22 recommended) and npm.

```bash
npm install
npm run dev          # PWA at http://localhost:5173
npm run worker:dev   # online rooms API at http://localhost:8787
```

`src/lib/config.ts` automatically points the browser at `http://localhost:8787` when the site is opened on `localhost` or `127.0.0.1`, so no config change is needed for local online play. Open the site in two browser windows/profiles (or one normal + one private window) to test two players; sessions are stored per browser profile.

Useful scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck (app + Worker) and build PWA into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | TypeScript checks for both app and Worker |
| `npm run worker:dev` | Local Wrangler dev server for the online API |
| `npm run worker:deploy` | Deploy the online API Worker to Cloudflare |
| `npm run site:deploy` | Build and deploy the PWA Worker to Cloudflare |
| `npm run icons` | Regenerate PWA icons from `scripts/generate-icons.mjs` |

To smoke-test the online backend end to end:

```bash
npm run worker:dev                    # terminal 1
node scripts/worker-smoke.mjs         # terminal 2, defaults to http://127.0.0.1:8787
# or against production:
node scripts/worker-smoke.mjs https://skyteam-api.parsasam.ir
```

## Online architecture

- `POST /api/rooms` with `{ "seat": "pilot" | "copilot" }` creates a room and returns `{ code, seat, token }`.
- `GET /api/rooms/:code` reports whether a room exists and whether both seats are claimed (the UI uses it before joining).
- `GET /api/rooms/:code/ws?seat=...` or `?token=...` upgrades to a WebSocket. The Durable Object owns the authoritative `GameState`, validates every action, ignores client-supplied seat fields, and sends each pilot a snapshot where the opponent's unplaced dice are replaced with `0` (rendered as die backs).
- Seats are recovered with a token stored under `skyteam:session:v1`; invite links use `?room=CODE` (and `?seat=pilot` when a Co-pilot hosts, so the second player takes the open Pilot seat).
- Rooms expire after 24 hours without activity via a Durable Object alarm.
- Allowed browser origins live in `worker/env.ts`; add extras with the `ALLOWED_ORIGINS` comma-separated variable in `wrangler.toml` or the Cloudflare dashboard.

## Deployment

### 1. Cloudflare Static Assets (PWA)

The PWA is served by the `skyteam-site` Worker using Workers Static Assets (`wrangler.site.toml`) on the custom domain `skyteam.parsasam.ir`.

1. Manual deploy: `npx wrangler login && npm run site:deploy` (runs the build, then `wrangler deploy -c wrangler.site.toml`).
2. Add repository secrets in **Settings → Secrets and variables → Actions** to enable automatic deploys:
   - `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Workers Routes: Edit for the custom domain)
   - `CLOUDFLARE_ACCOUNT_ID`
3. `.github/workflows/deploy-site.yml` runs tests, builds the PWA, and deploys when those secrets exist (otherwise it skips with a notice).
4. The custom domain `skyteam.parsasam.ir` must not have an existing DNS record when first attaching it to the Worker. If you previously pointed it at GitHub Pages, delete the `skyteam` CNAME/A records in **Cloudflare → parsasam.ir → DNS**, then rerun the deploy; Cloudflare creates the Worker DNS record and certificate automatically.
5. GitHub Pages remains as a fallback via `.github/workflows/deploy-pages.yml` (`public/CNAME` contains `skyteam.parsasam.ir`). If you use it as the primary host instead, restore the GitHub Pages `CNAME` record and remove the `[[routes]]` block from `wrangler.site.toml`.

### 2. Cloudflare Worker (online rooms)

1. Create a Cloudflare API token with **Workers Scripts: Edit** (and access to the `parsasam.ir` zone for the custom domain) and note your Account ID.
2. Add repository secrets in **Settings → Secrets and variables → Actions**:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. `.github/workflows/deploy-worker.yml` typechecks the Worker and runs `wrangler deploy` when those secrets exist (otherwise it skips with a notice).
4. Manual alternative: `npx wrangler login && npm run worker:deploy`.

`wrangler.toml` declares a SQLite-backed Durable Object (`GameRoom`, migration `v1`), which works on the Workers Free plan, and a custom-domain route for `skyteam-api.parsasam.ir`. This is a first-level subdomain, so it is covered by the `parsasam.ir` zone's Universal SSL certificate (`*.parsasam.ir`); a nested hostname like `api.skyteam.parsasam.ir` would require Total TLS / Advanced Certificate Manager. When the `parsasam.ir` zone is active in the Cloudflare account, Wrangler creates the DNS record for that hostname automatically. If your zone is elsewhere, remove the `[[routes]]` block and attach the domain manually (or use the `workers.dev` URL and update `apiBase`).

### 3. Runtime config

`public/config.js` is loaded before the bundle and can be edited on the deployed site without rebuilding:

```js
window.SKYTEAM_CONFIG = {
  apiBase: "https://skyteam-api.parsasam.ir",
};
```

If `apiBase` is empty, the app falls back to `https://api.<site-hostname>`.

## PWA notes

- `registerType: 'prompt'` — when a new service worker is waiting, an in-app "A new version is ready → Reload" notice appears; accept it to activate the update.
- The first successful load pre-caches the app shell and shows "Ready to fly offline". Pass & play then works with no connection; online play obviously requires the Worker.
- Home, online setup and lobby pages stay upright and stack into a single column on portrait screens.
- Entering a flight on a phone attempts fullscreen (and landscape lock while fullscreen) to hide the browser top bar. If fullscreen is unavailable, the cockpit alone rotates 90° in portrait via CSS while the screen orientation stays unchanged, so the device's top bar stays at the top instead of moving to the side.
- Because the cockpit design canvas is 1280×640, it scales uniformly: desktop fills the viewport, phone landscape fills the height, and phone portrait is shown rotated 90°.

## Credits

Game design by Luc Rémond, published by Scorpion Masqué. This is an unofficial fan project built for personal play; all trademarks and game content belong to their respective owners.
