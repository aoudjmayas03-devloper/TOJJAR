import { spawn, spawnSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = process.cwd();
const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const persist = await mkdtemp(path.join(tmpdir(), 'tojjar-auth-integration-'));
const portServer = createServer();
await new Promise((resolve, reject) => portServer.listen(0, '127.0.0.1', resolve).once('error', reject));
const port = portServer.address().port;
await new Promise((resolve) => portServer.close(resolve));
const baseUrl = `http://127.0.0.1:${port}`;
let child;

function runWrangler(args) {
  const result = spawnSync(process.execPath, [wrangler, ...args], {
    cwd: root, encoding: 'utf8', env: process.env, timeout: 120_000,
  });
  if (result.status !== 0) {
    throw new Error(`Wrangler command failed (${args.join(' ')}):\n${result.stderr || result.stdout}`);
  }
  return result.stdout;
}
async function waitForHealth() {
  const deadline = Date.now() + 60_000;
  let lastError = 'Worker did not start';
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`wrangler dev exited early with code ${child.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
      lastError = `health returned HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Worker did not become healthy: ${lastError}`);
}
async function expectStatus(response, expected, label) {
  if (response.status !== expected) {
    const body = await response.text();
    throw new Error(`${label}: expected HTTP ${expected}, received ${response.status}: ${body.slice(0, 500)}`);
  }
  return response;
}
try {
  runWrangler(['d1', 'migrations', 'apply', 'tojjar-db', '--local', '--persist-to', persist, '--config', 'wrangler.toml', '--yes']);
  child = spawn(process.execPath, [wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', persist, '--config', 'wrangler.toml'], {
    cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs = (logs + chunk.toString()).slice(-12_000); });
  child.stderr.on('data', (chunk) => { logs = (logs + chunk.toString()).slice(-12_000); });
  await waitForHealth();

  const runId = randomUUID();
  const email = `qa+${runId}@example.invalid`;
  const password = `Tj-${randomUUID()}-Aa9!`;
  const registerBody = {
    fullName: 'TOJJAR Staging QA',
    businessName: `Staging Store ${runId.slice(0, 8)}`,
    email,
    password,
    preferredLanguage: 'en',
  };

  const health = await (await fetch(`${baseUrl}/api/health`)).json();
  if (health.ok !== true || health.database !== 'connected') throw new Error('Health response did not confirm local D1 connection.');

  const registered = await expectStatus(await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  }), 201, 'Register');
  const registerData = await registered.json();
  if (!registerData.token || registerData.user?.email !== email) throw new Error('Register response is missing token or expected user.');

  const meAfterRegister = await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${registerData.token}` },
  }), 200, '/api/auth/me after register');
  if ((await meAfterRegister.json()).user?.email !== email) throw new Error('/api/auth/me returned a different account after registration.');

  const loggedIn = await expectStatus(await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  }), 200, 'Login');
  const loginData = await loggedIn.json();
  if (!loginData.token || loginData.user?.email !== email) throw new Error('Login response is missing token or expected user.');

  await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loginData.token}` },
  }), 200, '/api/auth/me after login');

  await expectStatus(await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'definitely-wrong-password' }),
  }), 401, 'Reject incorrect password');

  // Exercise concurrent duplicate registration: exactly one account must be created.
  const raceEmail = `qa-race+${randomUUID()}@example.invalid`;
  const raceBody = { ...registerBody, email: raceEmail, businessName: 'Concurrent Registration QA' };
  const raceResults = await Promise.all([1, 2].map(() => fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(raceBody),
  })));
  const raceStatuses = raceResults.map((response) => response.status).sort((left, right) => left - right);
  if (raceStatuses[0] !== 201 || raceStatuses[1] !== 409) {
    throw new Error(`Concurrent duplicate registration returned unexpected statuses: ${raceStatuses.join(', ')}`);
  }

  // Restore a legacy PBKDF2 hash in the isolated local D1 database, then race two first logins.
  const legacySalt = randomBytes(16);
  const legacyKey = pbkdf2Sync(password, legacySalt, 310_000, 32, 'sha256');
  const legacyHash = 'pbkdf2-sha256$310000  await expectStatus(await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  }), 409, 'Reject duplicate email');

  await expectStatus(await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST', headers: { Authorization: `Bearer ${loginData.token}` },
  }), 200, 'Logout');
  await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loginData.token}` },
  }), 401, 'Reject revoked session');

  process.stdout.write('PASS: local Worker + D1 + Durable Object auth flow, duplicate-registration race, and concurrent legacy PBKDF2 logins.\n');
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  if (logs) process.stderr.write(`Last wrangler output:\n${logs}\n`);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5_000);
      child.once('exit', () => { clearTimeout(timeout); resolve(); });
    });
  }
  await rm(persist, { recursive: true, force: true });
}
 + legacySalt.toString('hex') + '  await expectStatus(await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  }), 409, 'Reject duplicate email');

  await expectStatus(await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST', headers: { Authorization: `Bearer ${loginData.token}` },
  }), 200, 'Logout');
  await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loginData.token}` },
  }), 401, 'Reject revoked session');

  process.stdout.write('PASS: local Cloudflare Worker + D1 + Durable Object auth flow (register → me → login → me → logout).\n');
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  if (logs) process.stderr.write(`Last wrangler output:\n${logs}\n`);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5_000);
      child.once('exit', () => { clearTimeout(timeout); resolve(); });
    });
  }
  await rm(persist, { recursive: true, force: true });
}
 + legacyKey.toString('hex');
  const sqlQuote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
  runWrangler([
    'd1', 'execute', 'tojjar-db', '--local', '--persist-to', persist, '--config', 'wrangler.toml',
    '--command', 'UPDATE auth_users SET password_hash = ' + sqlQuote(legacyHash) + ' WHERE email = ' + sqlQuote(email),
  ]);
  runWrangler([
    'd1', 'execute', 'tojjar-db', '--local', '--persist-to', persist, '--config', 'wrangler.toml',
    '--command', "UPDATE app_records SET payload = json_set(payload, '$.passwordHash', " + sqlQuote(legacyHash) + ") WHERE collection = 'users' AND id = (SELECT user_id FROM auth_users WHERE email = " + sqlQuote(email) + ')',
  ]);
  const concurrentLogins = await Promise.all([1, 2].map(() => fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  })));
  if (concurrentLogins.some((response) => response.status !== 200)) {
    const statuses = concurrentLogins.map((response) => response.status);
    throw new Error(`Concurrent legacy first-login returned unexpected statuses: ${statuses.join(', ')}`);
  }
  for (const response of concurrentLogins) {
    const data = await response.json();
    if (!data.token || data.user?.email !== email) throw new Error('Concurrent legacy login returned an unexpected session payload.');
    await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${data.token}` },
    }), 200, 'Concurrent legacy login /api/auth/me');
  }

  await expectStatus(await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  }), 409, 'Reject duplicate email');

  await expectStatus(await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST', headers: { Authorization: `Bearer ${loginData.token}` },
  }), 200, 'Logout');
  await expectStatus(await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loginData.token}` },
  }), 401, 'Reject revoked session');

  process.stdout.write('PASS: local Cloudflare Worker + D1 + Durable Object auth flow (register → me → login → me → logout).\n');
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  if (logs) process.stderr.write(`Last wrangler output:\n${logs}\n`);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 5_000);
      child.once('exit', () => { clearTimeout(timeout); resolve(); });
    });
  }
  await rm(persist, { recursive: true, force: true });
}
