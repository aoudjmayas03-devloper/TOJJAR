import test from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import app from './index';
import { PasswordHasher } from './password-hasher';
import { hashPassword, verifyPassword } from './auth-crypto';

type RecordRow = { collection: string; id: string; merchant_id: string | null; payload: string };
type SessionRow = { token_hash: string; user_id: string; merchant_id: string; expires_at: number };
type AuthUserRow = { email: string; user_id: string; merchant_id: string; password_hash: string; status: string };

class FakeStatement {
  private values: unknown[] = [];
  constructor(private db: FakeD1, private sql: string) {}
  bind(...values: unknown[]) { this.values = values; return this; }
  async first<T>() {
    if (this.sql.includes('FROM api_rate_limits')) return null as T | null;
    if (this.sql.includes('INSERT INTO api_rate_limits')) {
      const key = String(this.values[0]) + ':' + String(this.values[1]) + ':' + String(this.values[2]);
      const count = (this.db.limits.get(key) ?? 0) + 1;
      this.db.limits.set(key, count);
      return { request_count: count } as T;
    }
    if (this.sql.includes('FROM app_records')) {
      const row = this.db.records.find((item) => item.collection === this.values[0] && item.id === this.values[1]);
      return (row ? { payload: row.payload } : null) as T | null;
    }
    if (this.sql.includes('FROM auth_users')) {
      const row = this.db.authUsers.find((item) => item.email.toLowerCase() === String(this.values[0]).toLowerCase());
      return (row ? { ...row } : null) as T | null;
    }
    if (this.sql.includes('FROM auth_sessions')) {
      const row = this.db.sessions.find((item) => item.token_hash === this.values[0] && item.expires_at > Number(this.values[1]));
      return (row ? { user_id: row.user_id, merchant_id: row.merchant_id } : null) as T | null;
    }
    return null as T | null;
  }
  async all<T>() {
    if (this.sql.includes('FROM app_records')) {
      const rows = this.db.records.filter((item) => item.collection === this.values[0] &&
        (this.values.length < 2 || item.merchant_id === this.values[1]));
      return { results: rows.map((item) => ({ payload: item.payload })) as T[] };
    }
    return { results: [] as T[] };
  }
  async run() {
    if (this.sql.startsWith('INSERT INTO transaction_guard')) {
      if (this.db.lastChanges === 0) throw new Error('CHECK constraint failed: transaction_guard.ok');
      this.db.lastChanges = 1;
    } else if (this.sql.startsWith('DELETE FROM transaction_guard')) {
      this.db.lastChanges = 1;
    } else if (this.sql.startsWith('UPDATE auth_users')) {
      const [passwordHash, email, oldHash] = this.values;
      const row = this.db.authUsers.find((item) => item.email.toLowerCase() === String(email).toLowerCase() && item.password_hash === oldHash);
      if (row) row.password_hash = String(passwordHash);
      this.db.lastChanges = row ? 1 : 0;
    } else if (this.sql.startsWith('UPDATE app_records')) {
      const [payload, collection, id, merchantId] = this.values;
      const row = this.db.records.find((item) => item.collection === collection && item.id === id && item.merchant_id === merchantId);
      if (row) row.payload = String(payload);
      this.db.lastChanges = row ? 1 : 0;
    } else if (this.sql.startsWith('INSERT INTO app_records')) {
      const [collection, id, merchantId, payload] = this.values;
      const index = this.db.records.findIndex((item) => item.collection === collection && item.id === id);
      const row = { collection: String(collection), id: String(id), merchant_id: merchantId ? String(merchantId) : null, payload: String(payload) };
      if (index >= 0) this.db.records[index] = row; else this.db.records.push(row);
      this.db.lastChanges = 1;
    } else if (this.sql.startsWith('INSERT INTO auth_sessions')) {
      const [tokenHash, userId, merchantId, expiresAt] = this.values;
      this.db.sessions.push({ token_hash: String(tokenHash), user_id: String(userId), merchant_id: String(merchantId), expires_at: Number(expiresAt) });
      this.db.lastChanges = 1;
    }
    return { meta: { changes: this.db.lastChanges } };
  }
}
const testPasswordHasher = new PasswordHasher();
const PASSWORD_HASHER = {
  idFromName: (name: string) => ({ name }),
  get: (_id: unknown) => ({
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      testPasswordHasher.fetch(input instanceof Request ? input : new Request(input, init)),
  }),
} as unknown as DurableObjectNamespace;

class FakeD1 {
  records: RecordRow[] = [];
  sessions: SessionRow[] = [];
  authUsers: AuthUserRow[] = [];
  lastChanges = 0;
  limits = new Map<string, number>();
  prepare(sql: string) { return new FakeStatement(this, sql); }
  async batch(statements: FakeStatement[]) { return Promise.all(statements.map((statement) => statement.run())); }
}

test('demo login seeds an isolated sample workspace and returns a session', async () => {
  const DB = new FakeD1();
  const response = await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 200);
  const payload = await response.json() as { token: string; user: { merchantId: string; merchant: { isDemo: boolean } } };
  assert.ok(payload.token.length > 20);
  assert.equal(payload.user.merchantId, 'merch-demo-atlas');
  assert.equal(payload.user.merchant.isDemo, true);
  assert.ok(DB.records.some((row) => row.collection === 'products'));
  assert.ok(DB.records.some((row) => row.collection === 'orders'));
  assert.equal(DB.sessions.length, 1);
});

test('demo session can read its own authenticated profile', async () => {
  const DB = new FakeD1();
  const login = await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const { token } = await login.json() as { token: string };
  const response = await app.request('/api/auth/me', {
    headers: { Authorization: 'Bearer ' + token },
  }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 200);
  const payload = await response.json() as { user: { email: string; merchant: { isDemo: boolean } } };
  assert.equal(payload.user.email, 'demo@tojjar.dz');
  assert.equal(payload.user.merchant.isDemo, true);
});

test('storefront catalog never exposes purchase costs', async () => {
  const DB = new FakeD1();
  await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const response = await app.request('/api/storefront/products', {}, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 200);
  const payload = await response.json() as { products: Array<Record<string, unknown>> };
  assert.ok(payload.products.length >= 1);
  assert.ok(payload.products.every((product) => !('purchaseCostDzd' in product)));
});

test('public order tracking requires the full matching phone number', async () => {
  const DB = new FakeD1();
  await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const partial = await app.request('/api/storefront/track/TJ-DEMO-1001?phone=481904', {}, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(partial.status, 400);
  const full = await app.request('/api/storefront/track/TJ-DEMO-1001?phone=0552481904', {}, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(full.status, 200);
});


test('AI order draft endpoint requires an authenticated merchant session', async () => {
  const DB = new FakeD1();
  const response = await app.request('/api/ai/order-draft', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Salam, bghit hoodie taille M' }),
  }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com', GEMINI_API_KEY: 'test-key' });
  assert.equal(response.status, 401);
});

test('AI order draft validates message length before calling Gemini', async () => {
  const DB = new FakeD1();
  const login = await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const { token } = await login.json() as { token: string };
  const response = await app.request('/api/ai/order-draft', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'hi' }),
  }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com', GEMINI_API_KEY: 'test-key' });
  assert.equal(response.status, 400);
});

test('AI order draft reports a missing Gemini secret without exposing internals', async () => {
  const DB = new FakeD1();
  const login = await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const { token } = await login.json() as { token: string };
  const response = await app.request('/api/ai/order-draft', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Salam, bghit hoodie taille M' }),
  }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 503);
  const payload = await response.json() as { code: string };
  assert.equal(payload.code, 'AI_NOT_CONFIGURED');
});

test('AI order draft calls Gemini, normalizes unknown fields, and stores a merchant-scoped draft', async () => {
  const DB = new FakeD1();
  const login = await app.request('/api/auth/demo', { method: 'POST' }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  const { token } = await login.json() as { token: string };
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  let requestedKey = '';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = String(input);
    requestedKey = new Headers(init?.headers).get('x-goog-api-key') ?? '';
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({
        customerName: 'Amine Bensaid', phone: '0554129901', wilaya: 'Alger',
        commune: 'Hydra', address: null, productName: 'Casbah Heavyweight Hoodie',
        size: 'M', color: 'Midnight Navy', quantity: 2, notes: null,
        missingFields: [], ambiguities: [], detectedLanguage: 'Darija / French',
        confidenceNotes: ['Name and phone were explicit.'],
      }) }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    const response = await app.request('/api/ai/order-draft', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Bonjour, Amine Bensaid, 0554129901, Alger Hydra, 2 hoodies M navy.' }),
    }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com', GEMINI_API_KEY: 'test-gemini-secret' });
    assert.equal(response.status, 200);
    const payload = await response.json() as { draft: { draftId: string; customerName: string; address: string | null; missingFields: string[] } };
    assert.equal(payload.draft.customerName, 'Amine Bensaid');
    assert.equal(payload.draft.address, null);
    assert.ok(payload.draft.missingFields.includes('address'));
    assert.match(payload.draft.draftId, /^aid-/);
    assert.match(requestedUrl, /gemini-3\.5-flash-lite:generateContent$/);
    assert.equal(requestedKey, 'test-gemini-secret');
    assert.ok(DB.records.some((row) => row.collection === 'aiDrafts' && row.id === payload.draft.draftId));
    assert.ok(DB.records.some((row) => row.collection === 'auditLogs'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('merchant profile updates cannot grant a higher plan without billing authorization', async () => {
  const DB = new FakeD1();
  const login = await app.request('/api/auth/demo', { method: 'POST' }, {
    DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com',
  });
  const { token } = await login.json() as { token: string };
  const response = await app.request('/api/settings/profile', {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ businessName: 'Atelier Kenza', planId: 'business' }),
  }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 200);
  const payload = await response.json() as { user: { merchant: { planId: string; businessName: string } } };
  assert.equal(payload.user.merchant.businessName, 'Atelier Kenza');
  assert.equal(payload.user.merchant.planId, 'pro');
});


test('legacy Express scrypt password hashes remain verifiable during migration', async () => {
  const salt = '0123456789abcdef0123456789abcdef';
  const legacyHash = salt + ':' + scryptSync('correct horse battery staple', salt, 64).toString('hex');
  assert.equal(await verifyPassword('correct horse battery staple', legacyHash), true);
  assert.equal(await verifyPassword('incorrect password', legacyHash), false);
});

test('new Worker password hashes use PBKDF2 and verify successfully', async () => {
  const encoded = await hashPassword('a long test password');
  assert.match(encoded, /^pbkdf2-sha256\$310000\$/);
  assert.equal(await verifyPassword('a long test password', encoded), true);
  assert.equal(await verifyPassword('another password', encoded), false);
});


test('successful legacy login upgrades auth index and user document together', async () => {
  const DB = new FakeD1();
  const salt = 'abcdef0123456789abcdef0123456789';
  const legacyHash = salt + ':' + scryptSync('legacy account password', salt, 64).toString('hex');
  const user = {
    id: 'user-legacy', merchantId: 'merchant-legacy', fullName: 'Legacy User',
    email: 'legacy@example.test', passwordHash: legacyHash, role: 'owner' as const,
    emailVerified: true, status: 'active' as const, createdAt: '2026-01-01T00:00:00.000Z',
  };
  const merchant = {
    id: 'merchant-legacy', businessName: 'Legacy Shop', storeSlug: 'legacy-shop',
    storeTagline: '', storefrontEnabled: false, defaultWilaya: 'Alger',
    defaultDeliveryFeeDzd: 500, preferredLanguage: 'en' as const, planId: 'free' as const,
    isDemo: false, createdAt: '2026-01-01T00:00:00.000Z',
  };
  DB.records.push(
    { collection: 'users', id: user.id, merchant_id: merchant.id, payload: JSON.stringify(user) },
    { collection: 'merchants', id: merchant.id, merchant_id: merchant.id, payload: JSON.stringify(merchant) },
  );
  DB.authUsers.push({
    email: user.email, user_id: user.id, merchant_id: merchant.id,
    password_hash: legacyHash, status: 'active',
  });
  const response = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'legacy account password' }),
  }, { DB: DB as unknown as D1Database, PASSWORD_HASHER, APP_ORIGIN: 'https://tojjar.com' });
  assert.equal(response.status, 200);
  assert.ok(DB.authUsers[0].password_hash.startsWith(['scrypt', '16384', '8', '5', ''].join('
  const storedUser = JSON.parse(DB.records.find((row) => row.collection === 'users')!.payload) as { passwordHash: string };
  assert.equal(storedUser.passwordHash, DB.authUsers[0].password_hash);
  assert.equal(DB.sessions.length, 1);
});

test('password recovery endpoints clearly report that email delivery is not configured', async () => {
  const DB = new FakeD1();
  for (const path of ['/api/auth/forgot-password', '/api/auth/reset-password']) {
    const response = await app.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(path.endsWith('forgot-password')
        ? { email: 'merchant@example.com' }
        : { token: 'sample-token', password: 'new-password-123' }),
    }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
    assert.equal(response.status, 503);
    const payload = await response.json() as { code: string; error: string };
    assert.equal(payload.code, 'ACCOUNT_RECOVERY_NOT_CONFIGURED');
    assert.match(payload.error, /not available yet/i);
  }
  assert.equal(DB.records.length, 0);
  assert.equal(DB.sessions.length, 0);
});
)));
  const storedUser = JSON.parse(DB.records.find((row) => row.collection === 'users')!.payload) as { passwordHash: string };
  assert.equal(storedUser.passwordHash, DB.authUsers[0].password_hash);
  assert.equal(DB.sessions.length, 1);
});

test('password recovery endpoints clearly report that email delivery is not configured', async () => {
  const DB = new FakeD1();
  for (const path of ['/api/auth/forgot-password', '/api/auth/reset-password']) {
    const response = await app.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(path.endsWith('forgot-password')
        ? { email: 'merchant@example.com' }
        : { token: 'sample-token', password: 'new-password-123' }),
    }, { DB: DB as unknown as D1Database, APP_ORIGIN: 'https://tojjar.com' });
    assert.equal(response.status, 503);
    const payload = await response.json() as { code: string; error: string };
    assert.equal(payload.code, 'ACCOUNT_RECOVERY_NOT_CONFIGURED');
    assert.match(payload.error, /not available yet/i);
  }
  assert.equal(DB.records.length, 0);
  assert.equal(DB.sessions.length, 0);
});
