import test from 'node:test';
import assert from 'node:assert/strict';
import { scrypt as scryptCallback } from 'node:crypto';
import { PasswordHasher } from './password-hasher';

const hasher = new PasswordHasher();
async function post(body: string, headers: Record<string, string> = {}) {
  return hasher.fetch(new Request('https://password-hasher.test/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  }));
}
async function verify(password: string, storedHash: string) {
  const response = await post(JSON.stringify({ action: 'verify', password, storedHash }));
  return response.json() as Promise<{ ok?: boolean; valid?: boolean }>;
}

test('password hasher creates and verifies the current scrypt format', async () => {
  const response = await post(JSON.stringify({ action: 'hash', password: 'correct horse battery staple' }));
  assert.equal(response.status, 200);
  const result = await response.json() as { ok: boolean; hash: string };
  assert.equal(result.ok, true);
  assert.match(result.hash, /^scrypt\$16384\$8\$5\$/);
  assert.equal((await verify('correct horse battery staple', result.hash)).valid, true);
  assert.equal((await verify('incorrect password', result.hash)).valid, false);
});

test('password hasher accepts previous PBKDF2 100k and 310k hashes', async () => {
  const password = 'previous-account-password';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  for (const iterations of [100_000, 310_000]) {
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, 256);
    const toHex = (bytes: Uint8Array) => Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
    const stored = `pbkdf2-sha256$${iterations}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
    assert.equal((await verify(password, stored)).valid, true);
    assert.equal((await verify('wrong', stored)).valid, false);
  }
});

test('password hasher accepts legacy Express scrypt hashes', async () => {
  const password = 'legacy-password';
  const salt = '0123456789abcdef0123456789abcdef';
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, 64, (error, key) => error ? reject(error) : resolve(key));
  });
  const stored = `${salt}:${derived.toString('hex')}`;
  assert.equal((await verify(password, stored)).valid, true);
  assert.equal((await verify('wrong', stored)).valid, false);
});

test('password hasher rejects unsupported PBKDF2 work factors', async () => {
  const response = await verify('password', 'pbkdf2-sha256$999999$' + '11'.repeat(16) + '$' + '22'.repeat(32));
  assert.equal(response.valid, false);
});

test('password hasher rejects malformed JSON, extra fields, and oversized requests', async () => {
  assert.equal((await post('{')).status, 500);
  assert.equal((await post(JSON.stringify({ action: 'hash', password: 'password', extra: true }))).status, 400);
  assert.equal((await post(JSON.stringify({ action: 'hash', password: 'x'.repeat(1025) }))).status, 400);
  assert.equal((await post(' '.repeat(1025))).status, 413);
});

test('password hasher rejects non-POST requests', async () => {
  const response = await hasher.fetch(new Request('https://password-hasher.test/', { method: 'GET' }));
  assert.equal(response.status, 405);
});
