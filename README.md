# TOJJAR

TOJJAR is a multilingual commerce workspace for merchants, with order management, product and stock tracking, customer records, profit estimates, a public storefront, and an experimental AI-assisted order-draft workflow.

## Project layout

- React + Vite frontend
- Express API backend
- JSON-file demo/pilot store (persisted on a mounted disk when deployed)
- Gemini-powered order extraction (optional; requires a server-side API key)

## Run locally

Requirements: Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

The app and API are served together at `http://localhost:3000` in development. Set `GEMINI_API_KEY` in the server environment to enable AI order extraction.

## Deployment architecture

The current backend is an Express/Node service and writes its pilot data to the local filesystem. It is **not a Cloudflare Worker/D1 backend yet**. Deploying the entire application as a static Cloudflare Pages site would leave authentication, orders, inventory, and AI endpoints unavailable.

Use this supported split deployment for the current codebase:

### 1. Backend on Render

Create a Web Service from this repository:

- Runtime: Node
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Add a persistent disk mounted at `/var/data`
- Set `DATA_DIR=/var/data`
- Set `NODE_ENV=production`
- Set `GEMINI_API_KEY` as a secret if AI extraction is required
- After the frontend is deployed, set `APP_ORIGIN` to the exact Cloudflare Pages origin (for example, `https://your-project.pages.dev`)

The health endpoint is `/api/health`.

### 2. Frontend on Cloudflare Pages

Connect this GitHub repository to Cloudflare Pages:

- Build command: `npm install && npm run build:web`
- Build output directory: `dist`
- Root directory: `/`
- Add the environment variable `VITE_API_BASE_URL` with the Render backend origin (no trailing slash), for example `https://your-api.onrender.com`

The Pages frontend calls the Render API using that variable.

### Important data note

`0001_initial.sql` documents a Cloudflare D1-compatible schema, but the current Express backend does not execute that schema or use D1. The current persistence implementation is JSON-file based. The Render persistent disk is required to keep pilot data across restarts and deployments. A production Cloudflare-only deployment requires a separate backend migration to Workers + D1 and must be tested before switching.

## Checks

```bash
npm run lint
npm test
npm run build
```
