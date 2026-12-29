import { scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

type HashRequest =
  | { action: 'hash'; password: string }
  | { action: 'verify'; password: string; storedHash: string };

const CURRENT_N = 16_384;
const CURRENT_R = 8;
const CURRENT_P = 5;
const KEY_LENGTH = 64;
const MAX_BODY_BYTES = 1024;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

function unhex(value: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) return new Uint8Array();
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < value.length; i += 2) bytes[i / 2] = Number.parseInt(value.slice(i, i + 2), 16);
  return bytes;
}

function scrypt(password: string, salt: string, length = KEY_LENGTH, maxmem = 64 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, length, { N: CURRENT_N, r: CURRENT_R, p: CURRENT_P, maxmem }, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltCopy.buffer, iterations },
    material,
    256,
  );
  return new Uint8Array(bits);
}

function safeEqual(actual: Uint8Array, expected: Uint8Array): boolean {
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index];
  return difference === 0;
}

async function verifyStoredPassword(password: string, stored: string): Promise<boolean> {
  // Current format: scrypt$16384$8$5$<16-byte-salt-hex>$<64-byte-hash-hex>
  const parts = stored.split('$');
  if (parts[0] === 'scrypt') {
    if (parts.length !== 6 || parts[1] !== String(CURRENT_N) || parts[2] !== String(CURRENT_R) || parts[3] !== String(CURRENT_P)) return false;
    const salt = parts[4];
    const expected = unhex(parts[5]);
    if (!/^[0-9a-f]{32}$/i.test(salt) || expected.length !== KEY_LENGTH) return false;
    const actual = await scrypt(password, salt);
    return timingSafeEqual(actual, Buffer.from(expected));
  }

  // PBKDF2 hashes created by previous Worker releases.
  if (parts[0] === 'pbkdf2-sha256') {
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    if (![100_000, 310_000].includes(iterations)) return false;
    const salt = unhex(parts[2]);
    const expected = unhex(parts[3]);
    if (salt.length !== 16 || expected.length !== 32) return false;
    return safeEqual(await pbkdf2(password, salt, iterations), expected);
  }

  // Legacy Express format: <32-hex-salt>:<128-hex-derived-key>.
  const legacy = stored.split(':');
  if (legacy.length === 2 && /^[0-9a-f]{32}$/i.test(legacy[0]) && /^[0-9a-f]{128}$/i.test(legacy[1])) {
    const expected = unhex(legacy[1]);
    const actual = await new Promise<Buffer | null>((resolve) => {
      scryptCallback(password, legacy[0], expected.length, (error, derived) => resolve(error ? null : derived));
    });
    return actual !== null && timingSafeEqual(actual, Buffer.from(expected));
  }
  return false;
}

export class PasswordHasher {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405 });
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
        return Response.json({ error: 'Request too large.' }, { status: 413 });
      }
      let input: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return Response.json({ error: 'Invalid request.' }, { status: 400 });
        }
        input = parsed as Record<string, unknown>;
      } catch {
        return Response.json({ error: 'Malformed JSON request.' }, { status: 400 });
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return Response.json({ error: 'Invalid request.' }, { status: 400 });
      }
      const keys = Object.keys(input).sort().join(',');
      const action = input.action;
      const password = input.password;
      if (typeof password !== 'string' || password.length < 1 || password.length > 128) {
        return Response.json({ error: 'Invalid request.' }, { status: 400 });
      }

      if (action === 'hash' && keys === 'action,password') {
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        const derived = await scrypt(password, salt);
        const hash = `scrypt$${CURRENT_N}$${CURRENT_R}$${CURRENT_P}$${salt}$${derived.toString('hex')}`;
        return Response.json({ ok: true, hash });
      }

      if (action === 'verify' && keys === 'action,password,storedHash' && typeof input.storedHash === 'string' && input.storedHash.length <= 256) {
        const valid = await verifyStoredPassword(password, input.storedHash);
        return Response.json({ ok: true, valid });
      }
      return Response.json({ error: 'Invalid request.' }, { status: 400 });
    } catch (error) {
      // Do not log passwords, hashes, request bodies, or derived key material.
      const code = error instanceof Error ? error.name : 'UnknownError';
      console.error('PasswordHasher request failed:', code);
      return Response.json({ error: 'Password operation failed.', code }, { status: 500 });
    }
  }
}
