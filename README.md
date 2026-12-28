# TOJJAR

TOJJAR is a multilingual commerce workspace for merchants, with order management, product and stock tracking, customer records, profit estimates, a public storefront, and an experimental AI-assisted order-draft workflow.

## Application architecture

- React + Vite frontend.
- Existing Express API retained on the `main` branch.
- Cloudflare-native migration in progress on `cloudflare-native`.
- Target deployment: one Cloudflare Worker serving static assets and API routes, with Cloudflare D1 persistence.

## Current Cloudflare migration status

The `cloudflare-native` branch contains the Hono Worker, static asset binding, D1 repository and migrations, and Cloudflare deployment commands.

Implemented Worker endpoints:
- `GET /api/health`
- `GET /api/public/plans`
- `POST /api/public/profit-estimate`
- `POST /api/public/contact`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

New Worker registrations use PBKDF2-SHA-256 password hashes and persistent hashed session tokens. The public calculator, contact, registration, and login endpoints use D1-backed rate limiting. The migration is **not production-ready**: demo and legacy data import, storefront, dashboard, commerce CRUD, password-reset/verification, and AI routes still need to be ported and tested. Unmigrated API paths intentionally return HTTP 501. The production `main` branch remains unchanged.

See [worker/README.md](worker/README.md) for the exact setup and remaining work.

## Cloudflare commands

1. Create a D1 database named `tojjar-db` and copy its database ID into `wrangler.toml`.
2. Apply migrations: `npx wrangler d1 migrations apply tojjar-db --remote`.
3. Set `APP_ORIGIN` to the deployed site origin.
4. Add AI credentials as Worker secrets only; never commit them.
5. Run:

```bash
npm install
npm run dev:cloudflare
npm run build:cloudflare
npm run deploy:cloudflare
```

Do not deploy this migration branch to production until all required endpoints and data migration are complete.

## Existing local Express development

Requirements: Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

## Validation

```bash
npm run lint
npm test
npm run build
```
