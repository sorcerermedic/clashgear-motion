# Motion

Describe a video, attach a reference clip and your own logo/images, and an AI "motion designer" (Vesper) writes it as code. A headless-Chrome renderer turns that code into an MP4 with sub-frame motion blur.

```
browser ──► frontend/ (React page)
              │  /api/motion/*
              ▼
           backend/ (Fastify routes) ──► Anthropic API   writes film.js, looks at stills, fixes it
              │  x-token
              ▼
           renderer/ (Node + headless Chrome + ffmpeg)   frames → H.264 MP4 + poster
```

Pipeline per film: brief (+ frames of the reference video) → Claude writes `film.js` under the rules in `backend/src/motion/rules/` → the renderer returns stills at chosen timecodes → Claude reviews and fixes (up to 4 rounds) → final render with motion blur → MP4 + poster. A revision is a new film whose parent is the one it changes.

## What is in the box

| Path | What it is |
|---|---|
| `backend/src/motion/` | The product: routes (`index.js`), storage (`db.js`), pipeline (`pipeline.js`), system-prompt rules (`rules/*.md`) |
| `backend/src/{store,config}.js`, `backend/src/host/*`, `backend/src/auth.js` | Small stand-ins for the host app: sqlite handle, key/session store, Turnstile check, VPN-guard hook, three sign-in routes. Replace with your own auth |
| `backend/server.example.js` | Boots Fastify with the above |
| `renderer/` | `server.mjs` (render service), `runtime/engine.js` (FILM timeline engine) and `runtime/palette.js` (OKLCH colour roles), `fonts.mjs` (font library download), `test_film.js` |
| `frontend/src/pages/Motion.tsx` | Landing, composer + library, and job pages (`view="landing" \| "app" \| "job"`) |
| `frontend/src/components/**`, `frontend/src/lib/**` | UI pieces and the API client. `MotionNav.tsx` (a plain top bar), `authApi.ts` (login / free key / session) and `AiChatDemo.tsx` (two small helpers) are minimal stand-ins |
| `frontend/src/motion.css`, `frontend/tailwind.config.js` | The dark theme tokens (`.motion-dark`), glass/press helpers, animations, and the Tailwind colour mapping the components use |

No keys, tokens, hosts or database files are included. Every value that has to be filled in is empty in `backend/.env.example`.

## Setup

Node 24+ everywhere (the backend uses the built-in `node:sqlite`). The renderer machine needs Linux, a full ffmpeg build (`tmix` and `select` filters; the distro package is fine) and a `chrome-headless-shell` binary.

**1. Renderer** (any Linux box; keep it private)

```
cd renderer
cp .env.example .env                  # fill MOTION_TOKEN (any long random string, same as the backend) and CG_MOTION_CHROME
npx @puppeteer/browsers install chrome-headless-shell@stable --path ./chrome   # prints the binary path → CG_MOTION_CHROME
node fonts.mjs runtime/fonts          # one-time font download
node --env-file=.env server.mjs       # listens on 127.0.0.1:8003
```

Job files go to `CG_MOTION_WORK` (default `/var/lib/cg-motion`; the folder must be writable, or point it somewhere else). Tune `CG_MOTION_WORKERS` and `CG_MOTION_SLOTS` to your cores; `.env.example` lists every renderer variable.

**2. Backend**

```
cd backend
npm install
cp .env.example .env                  # fill ANTHROPIC_API_KEY and MOTION_TOKEN (same value as the renderer's token file)
node --env-file=.env server.example.js
node -e "import('./src/host/db.js').then(m => console.log(m.createKey('owner').secret))"   # an unlimited admin key
```

Point `MOTION_RENDERER_PORT` at the renderer (forward it over a tunnel if it is on another machine).

**3. Frontend**

Copy `frontend/src` into a Vite + React + Tailwind v3 app, merge `tailwind.config.js` (it also needs `tailwindcss-animate`), and import `src/motion.css` from your entry file. Extra packages: `react-router-dom`, `framer-motion`, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`. Routes:

```
/motion          → <Motion view="landing" />
/motion/app      → <Motion view="app" />
/motion/v/:id    → <Motion view="job" />
```

Proxy `/api` to the backend. `Motion.tsx` links an example film at `/motion-examples/vesper-launch.mp4` (+ `.jpg`); put your own there or change `EXAMPLE` near the top of the file. `frontend/tsconfig.json` type-checks cleanly against this tree.

## Behaviour worth knowing

- **Keys.** Sign-in is a bearer key (`cgs_…`) exchanged for a cookie. A key labelled `owner` is unlimited and can list every film. One click on the landing page mints a free key.
- **Limits** (free keys, per key and per IP, per 24 h): `MOTION_FREE_NEW` new films, `MOTION_FREE_TOTAL` films + revisions, `MOTION_FREE_USD` spend; `MOTION_DAILY_USD` caps the whole service; `MOTION_JOB_MAX_USD` caps one film. Films that fail on the server side do not count against a user's day.
- **Maintenance.** `MOTION_MAINTENANCE=1` stops new films for everyone but owner keys; finished videos stay readable.
- **Sharing.** A film is private to its key until its owner flips it public; public films are readable by link.
- **Uploads.** One required reference video (≤ 80 MB) plus up to 8 images/clips, 95 MB total.
- **Resume.** After a backend restart, running films are picked up again (the reference is kept on disk until the film is done).
- **Turnstile.** Off unless `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` are both set.
- **Renderer isolation.** Chrome runs with every request answered from the job directory only, and a dead proxy for everything else; keep the service on loopback or a private tunnel and authenticate with `x-token`.

## Rules and engine

`backend/src/motion/rules/*.md` are the system prompt and `renderer/runtime/{engine,palette}.js` are the engine the prompt describes; they have to agree with each other (the contract in `contract.md` names the engine's API). Their motion grammar and colour model follow the Higgsfield "higgsfield-motion-saas" skill, so check that skill's terms before publishing them under a licence of your own.

## Not included

Anything that belongs to a shop or another product: storefront / reseller code, another product's anti-abuse and fingerprinting code, admin panels, example videos, the database, logs, `.env` files.

## License

[GNU AGPL-3.0](LICENSE). If you run a modified version as a network service, you must offer its source to its users.
