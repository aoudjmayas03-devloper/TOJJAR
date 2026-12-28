#!/usr/bin/env node
/**
 * Prepare a private SQL import from the legacy TOJJAR JSON store.
 * This script never connects to Cloudflare and never reads secrets from env.
 *
 * Usage:
 *   node scripts/prepare-d1-import.mjs /path/to/tojjar-store.json
 *   node scripts/prepare-d1-import.mjs /path/to/tojjar-store.json /path/to/tojjar-d1-import.sql
 */
import fs from 'node:fs';
import path from 'node:path';

const inputPath = process.argv[2];
const outputPath = process.argv[3] || path.resolve('tojjar-d1-import.sql');
if (!inputPath) {
  console.error('Usage: node scripts/prepare-d1-import.mjs <tojjar-store.json> [output.sql]');
  process.exit(2);
}
const fail = (message) => { console.error(\`Import preparation stopped: \${message}\`); process.exit(1); };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arrays = ['plans','merchants','users','products','customers','orders','expenses','aiDrafts','auditLogs','contacts'];
let state;
try { state = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8')); }
catch (error) { fail(\`Cannot read valid JSON input (\${error.message}).\`); }
if (!isObject(state)) fail('The JSON root must be an object.');
for (const key of arrays) if (!Array.isArray(state[key])) fail(\`Missing or invalid array: \${key}.\`);

const merchants = state.merchants.filter((m) => m && m.isDemo !== true);
const merchantIds = new Set(merchants.map((m) => m.id));
if (merchants.some((m) => typeof m.id !== 'string' || !m.id || typeof m.storeSlug !== 'string' || !m.storeSlug)) {
  fail('A non-demo merchant has a missing ID or store slug.');
}
const keepTenantRows = (key) => state[key].filter((row) => row && merchantIds.has(row.merchantId));
const users = keepTenantRows('users');
const products = keepTenantRows('products');
const customers = keepTenantRows('customers');
const orders = keepTenantRows('orders');
const expenses = keepTenantRows('expenses');
const aiDrafts = keepTenantRows('aiDrafts');
const auditLogs = keepTenantRows('auditLogs');
const contacts = state.contacts.filter(isObject);
const plans = state.plans.filter(isObject);

const unique = (values, label) => {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) fail(\`Duplicate \${label}: \${value}.\`);
    seen.add(value);
  }
};
unique(merchants.map(m => m.id), 'merchant ID');
unique(merchants.map(m => m.storeSlug), 'store slug');
unique(users.map(u => u.id), 'user ID');
unique(users.map(u => String(u.email || '').trim().toLowerCase()), 'user email');

const merchantById = new Map(merchants.map(m => [m.id, m]));
const customerById = new Map(customers.map(c => [c.id, c]));
const productById = new Map(products.map(p => [p.id, p]));
for (const user of users) {
  if (!merchantById.has(user.merchantId)) fail(\`User \${user.id} references a missing merchant.\`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email || '')) fail(\`User \${user.id} has an invalid email.\`);
  if (typeof user.passwordHash !== 'string' ||
      !(/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(user.passwordHash) ||
        /^pbkdf2-sha256\$\d+\$[0-9a-f]{32}\$[0-9a-f]{64}$/i.test(user.passwordHash))) {
    fail(\`User \${user.id} has an unsupported password hash; refusing to import credentials.\`);
  }
}
for (const [key, rows] of Object.entries({products,customers,orders,expenses,aiDrafts,auditLogs})) {
  for (const row of rows) if (!merchantById.has(row.merchantId)) fail(\`\${key} record \${row.id} references a missing merchant.\`);
}
for (const order of orders) {
  const customer = customerById.get(order.customerId);
  if (!customer || customer.merchantId !== order.merchantId) {
    fail(\`Order \${order.id} references a missing or cross-merchant customer.\`);
  }
  for (const item of order.items || []) {
    if (item.productId) {
      const product = productById.get(item.productId);
      if (!product || product.merchantId !== order.merchantId) {
        fail(\`Order \${order.id} references a missing or cross-merchant product.\`);
      }
    }
  }
}
for (const row of [...merchants,...users,...products,...customers,...orders,...expenses,...aiDrafts,...auditLogs,...contacts,...plans]) {
  if (!row || typeof row.id !== 'string' || !row.id) fail('A record is missing a string ID.');
}

const sqlString = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const jsonSql = (value) => sqlString(JSON.stringify(value));
const iso = (value) => typeof value === 'string' && value ? value : new Date(0).toISOString();
const statements = [];
const addRecord = (collection, row) => {
  const merchantId = typeof row.merchantId === 'string' ? row.merchantId : null;
  statements.push(
    \`INSERT INTO app_records (collection,id,merchant_id,payload,created_at,updated_at) VALUES (\${sqlString(collection)},\${sqlString(row.id)},\${merchantId === null ? 'NULL' : sqlString(merchantId)},\${jsonSql(row)},\${sqlString(iso(row.createdAt))},\${sqlString(iso(row.updatedAt || row.createdAt))});\`
  );
};
for (const row of plans) addRecord('plans', row);
for (const row of merchants) addRecord('merchants', row);
for (const row of users) {
  addRecord('users', row);
  statements.push(
    \`INSERT INTO auth_users (email,user_id,merchant_id,password_hash,status) VALUES (\${sqlString(row.email.toLowerCase())},\${sqlString(row.id)},\${sqlString(row.merchantId)},\${sqlString(row.passwordHash)},\${sqlString(row.status || 'active')});\`
  );
}
for (const [collection, rows] of Object.entries({products,customers,orders,expenses,aiDrafts,auditLogs,contacts})) {
  for (const row of rows) addRecord(collection, row);
}

// Sessions and reset tokens are intentionally not imported: users must sign in again.
// Demo merchants and their data are excluded; Worker demo login seeds a fresh demo workspace.
const counts = {plans:plans.length,merchants:merchants.length,users:users.length,products:products.length,customers:customers.length,orders:orders.length,expenses:expenses.length,aiDrafts:aiDrafts.length,auditLogs:auditLogs.length,contacts:contacts.length};
const header = [
  '-- PRIVATE TOJJAR D1 import. Contains merchant/customer PII and password hashes.',
  '-- Keep this file outside Git. Apply only after confirming the target D1 database.',
  '-- Existing sessions and password-reset tokens are intentionally not imported.',
  '-- Demo merchants (isDemo=true) and their tenant records are intentionally excluded.',
  '-- Generated by scripts/prepare-d1-import.mjs',
  ''
].join('\n');
try {
  fs.writeFileSync(path.resolve(outputPath), header + statements.join('\n') + '\n', {encoding:'utf8', flag:'wx', mode:0o600});
} catch (error) {
  fail(\`Cannot create output file (it may already exist; choose a new path): \${error.message}\`);
}
console.log('Private D1 import SQL prepared. No network connection or database changes were made.');
console.log(JSON.stringify(counts, null, 2));
console.log(\`Output: \${path.resolve(outputPath)}\`);
console.log('Review counts and SQL before applying it to a confirmed test database.');
