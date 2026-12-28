# TOJJAR — Cloudflare deployment preparation

This project is being prepared for one Cloudflare Worker serving both the Vite frontend assets and the Hono API, with Cloudflare D1 as the database.

**Do not deploy this branch to production yet.** The Worker API is only partially migrated. In particular, password reset/verification delivery, complete route-parity verification, and production data import remain pending. Legacy Express scrypt hashes can now be verified and upgraded to PBKDF2 at first successful login, provided the legacy user and auth rows are imported consistently into D1. Related order, product-stock, customer, and audit writes now use one D1 batch; stock changes use compare-and-swap guards so a concurrent inventory change aborts the whole batch rather than silently overwriting the latest stock. Profile settings and export routes are implemented, but still require end-to-end validation. The existing Express application and `main` branch remain the reference until route parity and migration tests are complete.

## What has been prepared

- `wrangler.toml` defines the Worker, static assets, and D1 binding.
- `migrations/0001_initial.sql` is the initial normalized SQLite schema.
- `migrations/0002_cloudflare_runtime.sql` adds the D1 document store, auth/session tables, and rate-limit storage.
- `migrations/0003_transaction_guard.sql` adds the transaction guard used by optimistic compare-and-swap writes.
- `scripts/check-cloudflare-config.mjs` blocks deployment when the D1 ID or public origin is still a placeholder.
- GitHub Actions runs the placeholder-tolerant configuration check so CI can validate the repository without access to the user's Cloudflare account.

## One-time Cloudflare account setup

Do these steps only when the Cloudflare account owner is ready:

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Create or select the account that will own TOJJAR.
3. From a trusted terminal, authenticate Wrangler with `npx wrangler login`.
4. Create the D1 database: `npx wrangler d1 create tojjar-db`.
5. Copy the returned database UUID into `database_id` in `wrangler.toml`. Do not use the database name in place of the UUID.
6. Set `APP_ORIGIN` in `wrangler.toml` to the exact HTTPS origin that will serve the frontend (no trailing path).
7. Verify local configuration with `npm run preflight:cloudflare`.
8. Apply the schema only after confirming the target database is the intended TOJJAR database: `npx wrangler d1 migrations apply tojjar-db --remote`.
9. Check migration state with `npx wrangler d1 migrations list tojjar-db --remote`.

## Deployment gate

The deployment command is deliberately guarded:

```bash
npm run deploy:cloudflare
```

It first checks that a real D1 UUID and HTTPS `APP_ORIGIN` are configured, then builds the frontend assets, and only then invokes Wrangler deployment.

Do not run it until all of the following are true:

- All frontend-used API routes have been inventoried, ported, and tested on the Worker; any intentionally unsupported route has an explicit product decision.
- Demo login and legacy account import are resolved; the Worker now supports first-login scrypt-to-PBKDF2 upgrade for imported legacy accounts.
- Existing merchant and demo data have been imported and verified.
- Order, storefront, tracking, AI, settings, and export workflows have end-to-end tests. Order persistence now batches related records transactionally and rejects stale stock writes; this still requires an integration test against a real D1 database before launch. AI route tests currently use a mocked Gemini response; verify the real secret and live API in a non-production environment before launch.
- D1 migrations have been reviewed and applied to the intended database.
- Authentication and tenant-isolation tests pass.
- The owner has reviewed the Cloudflare account, domain, and billing settings.

## Secrets

Never commit API keys, account tokens, or `.dev.vars`. Add secrets only when a migrated route actually needs them, using Wrangler's secret management. AI order extraction is ported, but the upstream call is not live-tested. Do not add `GEMINI_API_KEY` until Google eligibility and app-audience terms are confirmed. If approved, use Wrangler secret management; never commit the key or `.dev.vars`.

## CI behavior

GitHub Actions uses `npm run preflight:cloudflare:ci`, which verifies that the config keys and migration files exist while allowing deployment placeholders. This is a repository check, not proof that a Cloudflare account, D1 database, or production deployment is ready.

## Preparing a legacy data import

The legacy Express store persists its state in `data/tojjar-store.json` (or `$DATA_DIR/tojjar-store.json`). That file is private application data and is not expected to be committed to GitHub.

A guarded preparation utility is included:

```bash
node scripts/prepare-d1-import.mjs /secure/path/to/tojjar-store.json
```

It creates `tojjar-d1-import.sql` in the current directory with restrictive file permissions. The generated SQL contains merchant/customer personal data and password hashes. It is gitignored; never upload it to GitHub, paste it into chat, or share it publicly. Keep a protected backup of the source JSON and generated SQL.

The utility validates merchant ownership, order/customer/product relationships, unique IDs/emails, and supported legacy scrypt or Worker PBKDF2 password hashes. It excludes demo tenants, active sessions, and password-reset tokens. Users must sign in again after migration; their legacy scrypt hash is upgraded to PBKDF2 after a successful Worker login.

**Important:** This tool only prepares a SQL file; it does not connect to Cloudflare or apply anything. First use a separate, empty test D1 database, apply the three migrations, inspect the generated row counts and SQL, and run the import against that test database. Verify tenant counts and login behavior before planning a production import. Do not run the generated SQL against production until a verified backup, an explicit cutover plan, and a rollback plan exist.

Safety tests run in CI with `node --test scripts/prepare-d1-import.test.mjs`.
