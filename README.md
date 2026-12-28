# TOJJAR

TOJJAR is a multilingual commerce workspace for merchants, with order management, product and stock tracking, customer records, profit estimates, a public storefront, and an experimental AI-assisted order-draft workflow.

## Application architecture

- React + Vite frontend.
- Existing Express API retained on the `main` branch.
- Cloudflare-native migration in progress on `cloudflare-native`.
- Target deployment: one Cloudflare Worker serving static assets and API routes, with Cloudflare D1 persistence.

## Current Cloudflare migration status

The `cloudflare-native` branch contains the initial Hono Worker, static asset binding, D1 repository adapter, D1 migration, and Cloudflare deployment commands.

**This is an engineering branch, not yet a production-ready replacement.** Only `GET /api/health` is implemented in the Worker at this stage. Other API paths intentionally return HTTP 501 until their existing Express behavior has been ported and tested. Do not switch the production domain to this branch yet.

See [worker/README.md](worker/README.md) for the exact setup and current limitations.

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

The Cloudflare health endpoint is `/api/health`.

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
