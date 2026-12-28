import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const script = new URL('./prepare-d1-import.mjs', import.meta.url);
const legacyHash = 'a'.repeat(32) + ':' + 'b'.repeat(128);
const validState = () => ({
  plans: [{id:'free',name:'Free',monthlyPriceDzd:0}],
  merchants: [
    {id:'merch-live',businessName:'Live Shop',storeSlug:'live-shop',isDemo:false,createdAt:'2026-01-01T00:00:00.000Z'},
    {id:'merch-demo',businessName:'Demo',storeSlug:'demo-shop',isDemo:true,createdAt:'2026-01-01T00:00:00.000Z'}
  ],
  users: [
    {id:'user-live',merchantId:'merch-live',fullName:'Owner',email:'owner@example.test',passwordHash:legacyHash,status:'active',createdAt:'2026-01-01T00:00:00.000Z'},
    {id:'user-demo',merchantId:'merch-demo',fullName:'Demo',email:'demo@example.test',passwordHash:legacyHash,status:'active',createdAt:'2026-01-01T00:00:00.000Z'}
  ],
  products: [{id:'prod-live',merchantId:'merch-live',name:'Item',createdAt:'2026-01-01T00:00:00.000Z'}],
  customers: [{id:'cust-live',merchantId:'merch-live',name:'Customer',createdAt:'2026-01-01T00:00:00.000Z'}],
  orders: [{id:'ord-live',merchantId:'merch-live',customerId:'cust-live',items:[{productId:'prod-live'}],createdAt:'2026-01-01T00:00:00.000Z'}],
  expenses: [], aiDrafts: [], auditLogs: [], contacts: [], resetTokens: []
});

function runWithState(state, extraArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tojjar-import-test-'));
  const input = path.join(dir, 'legacy.json');
  const output = path.join(dir, 'import.sql');
  fs.writeFileSync(input, JSON.stringify(state));
  const result = spawnSync(process.execPath, [script.pathname, input, output, ...extraArgs], {encoding:'utf8'});
  return {dir,input,output,result};
}

test('prepares a tenant-safe import, preserves legacy hashes, and excludes demo tenant', () => {
  const {dir,output,result} = runWithState(validState());
  try {
    assert.equal(result.status, 0, result.stderr);
    const sql = fs.readFileSync(output, 'utf8');
    assert.match(sql, /INSERT INTO auth_users/);
    assert.match(sql, /owner@example\.test/);
    assert.match(sql, /scrypt|aaaaaaaa/);
    assert.match(sql, /merch-live/);
    assert.doesNotMatch(sql, /merch-demo|demo@example\.test/);
    assert.match(sql, /sessions.*intentionally not imported/i);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});

test('rejects an order that points to another tenant customer', () => {
  const state = validState();
  state.customers[0].merchantId = 'merch-demo';
  const {dir,result,output} = runWithState(state);
  try {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /cross-merchant customer/);
    assert.equal(fs.existsSync(output), false);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});

test('rejects unsupported or placeholder password hashes', () => {
  const state = validState();
  state.users[0].passwordHash = 'demo-login-only';
  const {dir,result,output} = runWithState(state);
  try {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /unsupported password hash/);
    assert.equal(fs.existsSync(output), false);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
});
