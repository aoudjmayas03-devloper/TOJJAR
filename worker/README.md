# TOJJAR Cloudflare runtime

This directory is the isolated Cloudflare Workers runtime on the `cloudflare-native` branch. The existing Express server on `main` remains unchanged.

## Implemented foundation

- Hono Worker entry point with secure response headers and origin-restricted CORS.
- Static frontend asset fallback served by the same Worker.
- D1 connectivity check at `GET /api/health`.
- D1 document repository with merchant-scoped reads and deletes.
- D1 migration for document records and hashed session-token storage.
- Other API routes deliberately return HTTP 501 until business logic, validation, authorization, and tests have been ported. This prevents the old Express API from being mistaken for a working Workers API.

## Cloudflare setup

1. Create a D1 database named `tojjar-db`.
2. Replace the placeholder `database_id` in `wrangler.toml` with its real ID.
3. Apply migrations: `npx wrangler d1 migrations apply tojjar-db --remote`.
4. Set `APP_ORIGIN` to the exact public TOJJAR origin.
5. Add `GEMINI_API_KEY` as a Worker secret if/when the Workers AI route is migrated. Never commit secrets.

## Commands

- Local Worker: `npm run dev:cloudflare`
- Build frontend assets: `npm run build:cloudflare`
- Deploy Worker + assets: `npm run deploy:cloudflare`

Do not direct production users to this branch until every required API route, authentication, data import, and end-to-end flow has passed tests.
