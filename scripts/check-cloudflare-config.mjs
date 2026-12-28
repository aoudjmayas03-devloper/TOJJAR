import fs from 'node:fs';
import path from 'node:path';

const allowPlaceholders = process.argv.includes('--allow-placeholders');
const configPath = path.resolve('wrangler.toml');
if (!fs.existsSync(configPath)) {
  console.error('Cloudflare preflight failed: wrangler.toml is missing.');
  process.exit(1);
}

const config = fs.readFileSync(configPath, 'utf8');
const databaseId = config.match(/^database_id\s*=\s*"([^"]+)"/m)?.[1];
const appOrigin = config.match(/^APP_ORIGIN\s*=\s*"([^"]+)"/m)?.[1];
const databaseName = config.match(/^database_name\s*=\s*"([^"]+)"/m)?.[1];

const errors = [];
if (!databaseName) errors.push('database_name is missing from wrangler.toml.');
if (!databaseId) {
  errors.push('D1 database_id is missing.');
} else if (!allowPlaceholders && (
  databaseId === 'REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID' ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(databaseId) ||
  /^0{8}-0{4}-0{4}-0{4}-0{12}$/i.test(databaseId)
)) {
  errors.push('Replace the D1 database_id with the real UUID from Cloudflare before deployment.');
}

if (!appOrigin) {
  errors.push('APP_ORIGIN is missing from [vars].');
} else if (!allowPlaceholders) {
  try {
    const parsed = new URL(appOrigin);
    if (parsed.protocol !== 'https:' || parsed.hostname === 'YOUR-TOJJAR-DOMAIN') {
      errors.push('Set APP_ORIGIN to the exact public HTTPS origin of TOJJAR.');
    }
  } catch {
    errors.push('APP_ORIGIN must be a valid HTTPS origin.');
  }
}

for (const migration of ['migrations/0001_initial.sql', 'migrations/0002_cloudflare_runtime.sql', 'migrations/0003_transaction_guard.sql']) {
  if (!fs.existsSync(path.resolve(migration))) errors.push(`Required migration is missing: ${migration}`);
}

if (errors.length) {
  console.error('Cloudflare preflight failed:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(allowPlaceholders
  ? 'Cloudflare CI preflight passed (deployment placeholders are permitted in CI only).'
  : 'Cloudflare deployment preflight passed. D1 ID, APP_ORIGIN, and migrations are configured.');
