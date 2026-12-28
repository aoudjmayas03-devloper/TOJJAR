# TOJJAR

TOJJAR is a multilingual commerce workspace for merchants, with order management, product and stock tracking, customer records, profit estimates, a public storefront, and an experimental AI-assisted order-draft workflow.

## Application architecture

- React + Vite frontend.
- Existing Express API retained on the `main` branch.
- Cloudflare-native migration in progress on `cloudflare-native`.
- Target deployment: one Cloudflare Worker serving static assets and API routes, with Cloudflare D1 persistence.

## Current Cloudflare migration status

The `cloudflare-native` branch contains the Hono Worker, static asset binding, D1 repository and migrations, and Cloudflare deployment commands.

Implemented Worker endpoints include public plans/contact/profit estimation, registration/login/logout/session lookup, product CRUD, expense CRUD, customer/activity reads, dashboard summary, and tenant-scoped order list/detail. The demo login endpoint, storefront catalog/order submission/tracking, order creation/status updates, profile settings, and JSON data export have been ported.

New Worker registrations use PBKDF2-SHA-256 password hashes and persistent hashed session tokens. The public calculator, contact, registration, and login endpoints use D1-backed rate limiting. The migration is **not production-ready**: existing merchant data import, legacy scrypt password compatibility, password-reset/verification delivery, complete route-parity verification, and comprehensive end-to-end tests remain pending. The AI route is implemented and unit-tested with a mocked Gemini response; live service activation and policy eligibility have not been verified. Unmigrated API paths intentionally return HTTP 501. The production `main` branch remains unchanged.

See [worker/README.md](worker/README.md) and [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) for setup, deployment safeguards, and remaining work.

## Cloudflare commands

1. Follow [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) to create D1 and configure Wrangler.
2. Run `npm run preflight:cloudflare` and apply the versioned D1 migrations.
3. Deploy only after route parity, data import, and end-to-end testing are complete.

The guarded deploy command is:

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
