import { randomBytes, randomUUID } from 'node:crypto';
import { writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !accountId) {
  throw new Error('Cloudflare staging requires GitHub secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. No Cloudflare resource was created.');
}
const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const runId = randomBytes(16).toString('hex');
const workerName = `tojjar-stg-${runId}`;
const databaseName = `tojjar-stg-${runId}`;
const ownerMarker = randomUUID();
const configPath = path.join(root, `wrangler.staging.${runId}.toml`);
let databaseId = null;
let databaseCreationAttempted = false;
let workerDeploymentAttempted = false;
let deployedUrl = null;

function wranglerRun(args, allowFailure = false) {
  const result = spawnSync(process.execPath, [wrangler, ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId }, timeout: 180_000,
  });
  if (!allowFailure && result.status !== 0) {
    throw new Error(`Wrangler command failed (${args.join(' ')}):\n${result.stderr || result.stdout}`);
  }
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}
async function cfApi(pathname, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${pathname}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}
async function assertWorkerAbsent() {
  const { response } = await cfApi(`/accounts/${accountId}/workers/scripts/${workerName}`);
  if (response.status === 200) throw new Error('Generated staging Worker name already exists; refusing to reuse it.');
  if (response.status !== 404) throw new Error(`Could not verify Worker-name uniqueness (HTTP ${response.status}).`);
}
async function assertDatabaseAbsent() {
  const { response, data } = await cfApi(`/accounts/${accountId}/d1/database?name=${encodeURIComponent(databaseName)}`);
  if (!response.ok || data.success !== true) throw new Error(`Could not verify D1-name uniqueness (HTTP ${response.status}).`);
  if ((data.result || []).some((item) => item.name === databaseName)) throw new Error('Generated staging D1 name already exists; refusing to reuse it.');
}
function parseCreatedDatabaseId(output) {
  try {
    const parsed = JSON.parse(output);
    const id = parsed?.result?.uuid ?? parsed?.uuid ?? parsed?.database?.uuid;
    if (typeof id === 'string') return id;
  } catch { /* Wrangler may include human-readable text around JSON. */ }
  const match = output.match(/(?:database_id|uuid|id)\s*[:=]\s*["']?([0-9a-f-]{36})/i);
  return match?.[1] ?? null;
}
async function resolveDatabaseId() {
  const { response, data } = await cfApi(`/accounts/${accountId}/d1/database?name=${encodeURIComponent(databaseName)}`);
  if (!response.ok || data.success !== true) throw new Error('Unable to resolve staging D1 database.');
  const found = (data.result || []).find((item) => item.name === databaseName);
  return found?.uuid ?? null;
}
async function cleanup() {
  const failures = [];
  try {
    if (workerDeploymentAttempted) {
      try {
        // The 128-bit random name was checked absent immediately before creation.
        // Cleanup is restricted to that exact per-run name; never use a shared/prod name.
        const { response } = await cfApi('/accounts/' + accountId + '/workers/scripts/' + workerName);
        if (response.status !== 404) {
          if (!response.ok) throw new Error('Worker lookup returned HTTP ' + response.status);
          const removed = await cfApi('/accounts/' + accountId + '/workers/scripts/' + workerName, { method: 'DELETE' });
          if (!removed.response.ok || removed.data.success !== true) throw new Error('Worker delete returned HTTP ' + removed.response.status);
          const verify = await cfApi('/accounts/' + accountId + '/workers/scripts/' + workerName);
          if (verify.response.status !== 404) throw new Error('Worker still exists after cleanup.');
        }
      } catch (error) {
        failures.push('Worker cleanup: ' + (error instanceof Error ? error.message : String(error)));
      }
    }
    if (databaseCreationAttempted) {
      try {
        const id = databaseId ?? await resolveDatabaseId();
        if (!id) throw new Error('Staging D1 database was created but its ID could not be resolved; manual cleanup may be required.');
        if (id) {
          const check = await cfApi('/accounts/' + accountId + '/d1/database/' + id);
          if (check.response.status !== 404) {
            if (!check.response.ok || check.data.success !== true || check.data.result?.name !== databaseName) {
              throw new Error('D1 identity could not be confirmed; database left untouched.');
            }
            const removed = await cfApi('/accounts/' + accountId + '/d1/database/' + id, { method: 'DELETE' });
            if (!removed.response.ok || removed.data.success !== true) throw new Error('D1 delete returned HTTP ' + removed.response.status);
            const verify = await cfApi('/accounts/' + accountId + '/d1/database/' + id);
            if (verify.response.status !== 404) throw new Error('D1 database still exists after cleanup.');
          }
        }
      } catch (error) {
        failures.push('D1 cleanup: ' + (error instanceof Error ? error.message : String(error)));
      }
    }
  } finally {
    await rm(configPath, { force: true });
  }
  if (failures.length) {
    process.stderr.write('STAGING CLEANUP FAILED: ' + failures.join(' | ') + '\\n');
    process.exitCode = 1;
  }
}
async function waitForHealth(url) {
  const deadline = Date.now() + 90_000;
  let last = 'Worker did not respond';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/api/health`);
      const body = await response.json().catch(() => ({}));
      if (response.ok && body.ok === true && body.database === 'connected') return;
      last = `HTTP ${response.status}: ${JSON.stringify(body)}`;
    } catch (error) { last = error instanceof Error ? error.message : String(error); }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`Staging Worker did not become healthy: ${last}`);
}

async function waitForAuthRoutes(url) {
  const deadline = Date.now() + 90_000;
  let consecutive = 0;
  let last = 'Auth routes are not ready';
  while (Date.now() < deadline) {
    try {
      const me = await fetch(`${url}/api/auth/me`, { method: 'GET', redirect: 'manual' });
      const login = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'missing@example.invalid', password: 'not-a-real-password' }),
        redirect: 'manual',
      });
      if (me.status === 401 && login.status === 401) {
        consecutive += 1;
        if (consecutive >= 5) return;
        last = 'Auth routes are responding; waiting for stable edge propagation';
      } else if ((me.status === 404 && me.headers.get('content-type')?.includes('text/html')) ||
                 (login.status === 404 && login.headers.get('content-type')?.includes('text/html'))) {
        consecutive = 0;
        last = `Edge route not ready yet (GET /me: ${me.status}, POST /login: ${login.status})`;
      } else {
        throw new Error(`Unexpected auth route readiness response (GET /me: ${me.status}, POST /login: ${login.status}).`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Unexpected auth route')) throw error;
      last = error instanceof Error ? error.message : String(error);
      consecutive = 0;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`Cloudflare auth routes did not become stable: ${last}`);
}

async function fetchWithEdgeRetry(url, options, label) {
  let last;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    last = await fetch(url, { ...options, redirect: 'manual' });
    if (!(last.status === 404 && last.headers.get('content-type')?.includes('text/html'))) return last;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return last;
}
async function expectStatus(response, expected, label) {
  if (response.status !== expected) {
    const body = await response.text();
    const details = { url: response.url, contentType: response.headers.get('content-type'), server: response.headers.get('server'), cfRay: response.headers.get('cf-ray'), location: response.headers.get('location') };
    throw new Error(`${label}: expected HTTP ${expected}, received ${response.status}; details=${JSON.stringify(details)}; body=${body.slice(0, 300)}`);
  }
  return response;
}

try {
  await assertWorkerAbsent();
  await assertDatabaseAbsent();

  databaseCreationAttempted = true;
  const created = wranglerRun(['d1', 'create', databaseName]);
  databaseId = parseCreatedDatabaseId(created.stdout + '\\n' + created.stderr);
  if (!databaseId) databaseId = await resolveDatabaseId();
  if (databaseId === '63b6d0fb-2b6d-4394-9d58-d8bc3d52eeae') {
    throw new Error('Safety stop: staging D1 resolved to the production database ID.');
  }

  const { response: subdomainResponse, data: subdomainData } = await cfApi(`/accounts/${accountId}/workers/subdomain`);
  if (!subdomainResponse.ok || !subdomainData.result?.subdomain) throw new Error('Cloudflare account has no workers.dev subdomain available for staging.');
  const subdomain = subdomainData.result.subdomain;
  deployedUrl = `https://${workerName}.${subdomain}.workers.dev`;

  const config = `name = "${workerName}"
main = "worker/index.ts"
workers_dev = true
compatibility_date = "2026-12-28"

[assets]
directory = "./dist"
binding = "ASSETS"
run_worker_first = true
not_found_handling = "single-page-application"

[[d1_databases]]
binding = "DB"
database_name = "${databaseName}"
database_id = "${databaseId}"
migrations_dir = "migrations"

[[durable_objects.bindings]]
name = "PASSWORD_HASHER"
class_name = "PasswordHasher"

[exports.PasswordHasher]
type = "durable-object"
storage = "sqlite"

[vars]
APP_ORIGIN = "${deployedUrl}"
STAGING_RUN_ID = "${ownerMarker}"
`;
  await writeFile(configPath, config, { flag: 'wx' });

  wranglerRun(['d1', 'migrations', 'apply', databaseName, '--remote', '--config', path.basename(configPath), '--force']);
  workerDeploymentAttempted = true;
  wranglerRun(['deploy', '--config', path.basename(configPath), '--name', workerName]);

  // Wrangler deployments may leave the per-script workers.dev route disabled.
  const enabled = await cfApi('/accounts/' + accountId + '/workers/scripts/' + workerName + '/subdomain', {
    method: 'POST',
    body: JSON.stringify({ enabled: true, previews_enabled: false }),
  });
  if (!enabled.response.ok || enabled.data.success !== true || enabled.data.result?.enabled !== true) {
    throw new Error('Could not enable the staging Worker workers.dev URL (HTTP ' + enabled.response.status + ').');
  }

  process.stdout.write(`STAGING URL: ${deployedUrl}; Worker: ${workerName}; D1: ${databaseName}\n`);
  await waitForHealth(deployedUrl);
  await waitForAuthRoutes(deployedUrl);
  let testId;
  let email;
  let password;
  let body;
  let registerResponse;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    testId = randomUUID();
    email = `qa+${testId}@example.invalid`;
    password = `Tj-${randomUUID()}-Qa7!`;
    body = {
      fullName: 'TOJJAR Cloudflare Staging QA',
      businessName: `Staging Store ${testId.slice(0, 8)}`,
      email, password, preferredLanguage: 'en',
    };
    registerResponse = await fetch(`${deployedUrl}/api/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'manual',
    });
    if (!(registerResponse.status === 404 && registerResponse.headers.get('content-type')?.includes('text/html'))) break;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  const register = await expectStatus(registerResponse, 201, 'Staging register');
  const registered = await register.json();
  if (!registered.token || registered.user?.email !== email) throw new Error('Staging register returned an unexpected user payload.');

  await expectStatus(await fetchWithEdgeRetry(`${deployedUrl}/api/auth/me`, {
    method: 'GET', redirect: 'manual', headers: { Authorization: `Bearer ${registered.token}` },
  }), 200, 'Staging /api/auth/me after register');

  const login = await expectStatus(await fetchWithEdgeRetry(`${deployedUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  }), 200, 'Staging login');
  const loggedIn = await login.json();
  if (!loggedIn.token || loggedIn.user?.email !== email) throw new Error('Staging login returned an unexpected user payload.');

  await expectStatus(await fetch(`${deployedUrl}/api/auth/me`, {
    method: 'GET', redirect: 'manual', headers: { Authorization: `Bearer ${loggedIn.token}` },
  }), 200, 'Staging /api/auth/me after login');
  await expectStatus(await fetch(`${deployedUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'wrong-password-123' }),
  }), 401, 'Staging rejects incorrect password');
  await expectStatus(await fetch(`${deployedUrl}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), 409, 'Staging rejects duplicate email');
  await expectStatus(await fetchWithEdgeRetry(`${deployedUrl}/api/auth/logout`, {
    method: 'POST', headers: { Authorization: `Bearer ${loggedIn.token}` },
  }), 200, 'Staging logout');
  await expectStatus(await fetch(`${deployedUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${loggedIn.token}` },
  }), 401, 'Staging rejects revoked session');

  process.stdout.write(`PASS: real Cloudflare staging auth flow at ${deployedUrl}\n`);
} finally {
  await cleanup();
}
