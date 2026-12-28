# TOJJAR Cloudflare runtime

This directory is the isolated Cloudflare Workers runtime on the `cloudflare-native` branch. The existing Express server on `main` remains unchanged.

## Implemented

- Hono Worker entry point with secure response headers and origin-restricted CORS.
- Static frontend asset fallback served by the same Worker.
- D1 connectivity check at `GET /api/health`.
- Public plans at `GET /api/public/plans`.
- Public profit estimator at `POST /api/public/profit-estimate`.
- Public contact submission at `POST /api/public/contact`, persisted to D1.
- Registration, login, rate-limited demo login with an idempotent sample workspace seed, logout, and current-session lookup.
- PBKDF2-SHA-256 password hashes for new Worker registrations; imported legacy Express scrypt hashes are verified and upgraded to PBKDF2 after a successful login. Opaque session tokens are SHA-256 hashed before D1 storage.
- D1-backed fixed-window rate limiting for public calculator, contact, registration, and login endpoints. Client IPs are SHA-256 hashed before storage.
- D1 document repository with merchant-scoped reads/deletes, transactional batch writes, and compare-and-swap protection for stock-changing order operations.
- Dashboard summary, merchant product CRUD, expense CRUD, customer/activity reads, and tenant-scoped order list/detail.
- Tenant-scoped order creation and status updates, including order transition validation, delivery event history, customer upsert, catalog cost snapshots, and stock checks. Related customer/product/order/audit records are persisted in a single D1 batch; stale product stock writes abort the entire batch.
- Public storefront catalog with purchase-cost fields removed, rate-limited COD order submission, server-side price/stock validation, and phone-verified order tracking.
- Authenticated `POST /api/ai/order-draft` using Gemini 3.5 Flash-Lite through the Workers-compatible REST API; drafts are normalized, stored per merchant in D1, and audited.
- Merchant profile read/update and merchant-scoped JSON data export.
- Dashboard summary with period KPIs, profit estimates, channel and wilaya breakdowns, daily series, and top products.

## Still pending

- Import existing production merchant data into D1 (the demo workspace is now seeded on first demo login).
- Import existing users/auth rows consistently so first-login legacy scrypt-to-PBKDF2 upgrade can be used for production accounts.
- Password-reset email delivery and account verification workflows. The two password-recovery API paths currently return an explicit HTTP 503 (`ACCOUNT_RECOVERY_NOT_CONFIGURED`) rather than pretending a reset email was sent.
- Full Worker integration and end-to-end tests across commerce flows. AI route tests currently mock Gemini and cover authentication, input validation, missing-secret handling, response normalization, and D1 persistence; no live Gemini request has been performed.
- Verify route parity against every API endpoint used by the frontend, including intentional 501 responses, before production.

Unmigrated API routes deliberately return HTTP 501. Password-recovery routes are an explicit exception: they return HTTP 503 with `ACCOUNT_RECOVERY_NOT_CONFIGURED` until secure token generation, email delivery, and verification are implemented. The old Express API is not silently proxied or treated as a working Workers API.

## Cloudflare setup

1. Follow [CLOUDFLARE_DEPLOYMENT.md](../CLOUDFLARE_DEPLOYMENT.md) to authenticate Wrangler and create the D1 database.
2. The initial schema, runtime tables, and transactional stock-write guard are in `migrations/0001_initial.sql`, `migrations/0002_cloudflare_runtime.sql`, and `migrations/0003_transaction_guard.sql`.
3. The D1 UUID and `APP_ORIGIN` are configured in `wrangler.toml` for the intended production domain. Confirm that the domain is active and routed to this Worker before production deployment.
4. Run `npm run preflight:cloudflare`, then apply migrations with `npx wrangler d1 migrations apply tojjar-db --remote`.
5. Do not activate Gemini until the account owner has verified Google eligibility and the app's intended audience is permitted by the applicable Gemini API terms. If activation is approved, add the key only as a Worker secret; never commit it.
6. Keep any local secret in an untracked `.dev.vars` file only if Gemini use has been approved for this app.

## Commands

- Local Worker: `npm run dev:cloudflare`
- Build frontend assets: `npm run build:cloudflare`
- Validate deployment configuration: `npm run preflight:cloudflare`
- Deploy Worker + assets after migrations, route parity, and security checks are complete: `npm run deploy:cloudflare`

Do not direct production users to this branch until every required API route, authentication, data import, and end-to-end flow has passed tests.
