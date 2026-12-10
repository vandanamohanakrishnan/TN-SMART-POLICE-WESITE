# TN Smart Police Portal (College Demo)

A college-project prototype of a statewide police administration dashboard.

> **Not an official Tamil Nadu Police service.** It is not connected to CCTNS, ICJS or any government system. Use fictional records only.

## Features
- Dashboard with district and station summaries
- District directory (38 districts) and searchable station list
- Add demonstration stations (admin only)
- Login with signed tokens, admin role check, audit log
- Live dashboard refresh over WebSockets (open two tabs and add a station)

Personnel, FIR, case, missing-person and document modules are placeholders for later phases.

## How it runs on Cloudflare

One Cloudflare Worker does everything, so there is nothing to configure between front and back end:

| Piece | Cloudflare service |
|---|---|
| React app (`frontend/`) | Workers static assets |
| API (`worker/`) | Worker (replaces the FastAPI backend) |
| Database | D1 (SQLite). Tables and seed data are created automatically on first request |
| Live refresh | Durable Object (`DashboardHub`) with WebSockets |
| Passwords / login tokens | Web Crypto (PBKDF2-SHA256 and HS256 JWT) |

## Deploy (no manual steps)

Pick whichever you like. Each one builds the app, creates the D1 database and Durable Object, and deploys.

### 1. One click: "Deploy to Cloudflare" button
Push this folder to a GitHub repository, then open this link, replacing `YOUR-USER/YOUR-REPO`:

`https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR-USER/YOUR-REPO`

Cloudflare copies the repo into your account, creates the database, builds, deploys and connects it for automatic redeploys on every push. It asks for an admin password; leave it blank to use the demo default.

### 2. Automatic deploys from GitHub Actions
Add two repository secrets once (Settings → Secrets and variables → Actions): `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`. After that, every push to `main` deploys, runs a health check and prints the live address in the run summary. Optional secrets `ADMIN_PASSWORD` and `JWT_SECRET` are applied automatically. Until the two secrets exist the workflow skips itself without failing.

### 3. Cloudflare dashboard Git integration
Workers & Pages → Create → Import a repository. Leave the build command empty and set the deploy command to `npx wrangler deploy` (it runs the build itself).

### 4. From your computer
```bash
npm install
npx wrangler login
npm run deploy
```

### What happens by itself
- Frontend dependencies are installed and the React app is built during `wrangler deploy`.
- The D1 database is created if missing; tables and the 38 districts plus 3 demo stations are created on the first request.
- A login-token signing key is generated and stored if you don't supply `JWT_SECRET`.
- The `admin` account is created on its first sign-in using `ADMIN_PASSWORD`, or `DemoAdmin@123` if you didn't set one. For anything public, set `ADMIN_PASSWORD` **before** the first sign-in. Hide the demo-password hint on the login page by building with `VITE_SHOW_LOGIN_HINT=false`.

## Run locally
```bash
npm install
cp .dev.vars.example .dev.vars     # Windows: copy .dev.vars.example .dev.vars
npm run dev                        # builds the frontend and serves everything on http://localhost:8787
```
Login: `admin` / `DemoAdmin@123` (or whatever you put in `.dev.vars`).
Local data lives in `.wrangler/state`; delete that folder to reset the database.

For frontend hot-reload: run `npx wrangler dev` in one terminal and `npm run dev --prefix frontend` in another, then open http://localhost:5173.

## API
`GET /health` · `POST /api/auth/login` · `GET /api/me` · `GET /api/districts` · `GET /api/stations` · `POST /api/stations` (admin) · `GET /api/dashboard` · `WS /ws/dashboard?token=…`

Failed sign-ins are rate limited (5 per 15 minutes per IP and username).

## Other ways to run
- **GitHub Pages (browser-only demo, no backend):** the included workflow (manual run only) builds with `VITE_DEMO=true`. Records are saved in each visitor's browser only.
- **Original FastAPI backend:** still included in `backend/` for local use (see `backend/.env.example`). Build the frontend with `VITE_API_URL=http://127.0.0.1:8000`. It is not used on Cloudflare.

## Notes
- Password hashing uses PBKDF2 at 100,000 iterations, the maximum Workers allow. A sign-in takes about 20 ms. If you ever see CPU-limit errors on sign-in on the free plan, move to the Workers Paid plan.
- The free plan supports Durable Objects (SQLite-backed) and D1, which is all this project needs.

## Data rules
- Seeded stations are fictional.
- Never enter real FIRs, personal information or confidential records.
- Verify district names against current official sources before submission.
