# TOJJAR Cloudflare runtime

This directory is the isolated Cloudflare Workers runtime on the `cloudflare-native` branch. The existing Express server on `main` remains unchanged.

## Implemented

- Hono Worker entry point with secure response headers and origin-restricted CORS.
- Static frontend asset fallback served by the same Worker.
- D1 connectivity check at `GET /api/health`.
- Public plans at `GET /api/public/plans`.
- Public profit estimator at `POST /api/public/profit-estimate`.
- Public contact submission at `POST /api/public/contact`, persisted to D1.
- Registration, login, logout, and current-session lookup.
- PBKDF2-SHA-256 password hashes for new Worker registrations; opaque session tokens are SHA-256 hashed before D1 storage.
- D1-backed fixed-window rate limiting for public calculator, contact, registration, and login endpoints. Client IPs are SHA-256 hashed before storage.
- D1 document repository with merchant-scoped reads and deletes.
- Merchant product CRUD, expense CRUD, customer listing, activity log listing, and dashboard summary.
- Tenant-scoped order list and order detail routes.
- Dashboard summary with period KPIs, profit estimates, channel and wilaya breakdowns, daily series, and top products.

## Still pending

- Import demo tenant and existing merchant data into D1.
- Compatibility or reset plan for legacy Express scrypt password hashes.
- Demo login, password-reset delivery, and account verification workflows.
- Storefront product/order/tracking routes.
- Order create/update routes.
- Settings/profile updates, data export, and AI order-draft extraction.
- Worker integration tests, tenant-isolation tests, and end-to-end tests.

Unmigrated API routes deliberately return HTTP 501. The old Express API is not silently proxied or treated as a working Workers API.

## Cloudflare setup

1. Create a D1 database named `tojjar-db`.
2. Replace the placeholder `database_id` in `wrangler.toml` with its real ID.
3. Apply migrations: `npx wrangler d1 migrations apply tojjar-db --remote`.
4. Set `APP_ORIGIN` to the exact public TOJJAR origin.
5. Add `GEMINI_API_KEY` as a Worker secret when the Workers AI route is migrated. Never commit secrets.

## Commands

- Local Worker: `npm run dev:cloudflare`
- Build frontend assets: `npm run build:cloudflare`
- Deploy Worker + assets: `npm run deploy:cloudflare`

Do not direct production users to this branch until every required API route, authentication, data import, and end-to-end flow has passed tests.
