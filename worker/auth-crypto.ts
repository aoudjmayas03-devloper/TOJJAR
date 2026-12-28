import { scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const PBKDF2_ITERATIONS = 310_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

function fromHex(value: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) return new Uint8Array();
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < value.length; i += 2) bytes[i / 2] = Number.parseInt(value.slice(i, i + 2), 16);
  return bytes;
}

async function derivePassword(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations },
    material,
    256
  );
  return new Uint8Array(bits);
}

function verifyLegacyScrypt(password: string, stored: string): Promise<boolean> {
  const [salt, hash, ...extra] = stored.split(':');
  if (extra.length > 0 || !/^[0-9a-f]{32}$/i.test(salt ?? '') || !/^[0-9a-f]{128}$/i.test(hash ?? '')) {
    return Promise.resolve(false);
  }
  const expected = fromHex(hash);
  return new Promise((resolve) => {
    // This matches the legacy Express store: scrypt(password, hexSaltString, 64).
    scryptCallback(password, salt, 64, (error, derived) => {
      if (error || derived.length !== expected.length) {
        resolve(false);
        return;
      }
      resolve(timingSafeEqual(derived, expected));
    });
  });
}

export function isLegacyScryptHash(stored: string): boolean {
  return /^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(stored);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (isLegacyScryptHash(stored)) return verifyLegacyScrypt(password, stored);
  const [scheme, iterationText, saltHex, expectedHex] = stored.split('$');
  const iterations = Number(iterationText);
  if (scheme !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) {
    return false;
  }
  const salt = fromHex(saltHex ?? '');
  const expected = fromHex(expectedHex ?? '');
  if (salt.length !== 16 || expected.length !== 32) return false;
  const actual = await derivePassword(password, salt, iterations);
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual[i] ^ expected[i];
  return difference === 0;
}

export function createSessionToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}
