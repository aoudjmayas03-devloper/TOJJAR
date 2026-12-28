import test from 'node:test';
import assert from 'node:assert/strict';
import { ConcurrentWriteError, D1Repository } from './repository';

class FakeStatement {
  sql: string;
  values: unknown[] = [];
  owner: FakeD1;
  constructor(owner: FakeD1, sql: string) { this.owner = owner; this.sql = sql; }
  bind(...values: unknown[]) { this.values = values; this.owner.last = this; return this; }
  async all<T>() {
    this.owner.last = this;
    const collection = String(this.values[0] ?? '');
    const merchantId = this.values.length > 1 ? String(this.values[1]) : null;
    const results = this.owner.records
      .filter((row) => row.collection === collection && (!merchantId || row.merchant_id === merchantId))
      .map((row) => ({ payload: JSON.stringify(row.payload) }));
    return { results: results as T[] };
  }
  async first<T>() { this.owner.last = this; return null as T | null; }
  async run() {
    this.owner.last = this;
    if (this.sql.startsWith('INSERT INTO transaction_guard') && this.owner.failGuard) {
      throw new Error('CHECK constraint failed: transaction_guard.ok');
    }
    if (this.sql.startsWith('INSERT INTO app_records')) {
      const [collection, id, merchantId, payload] = this.values;
      const row = { collection: String(collection), id: String(id), merchant_id: merchantId === null ? null : String(merchantId), payload: JSON.parse(String(payload)) };
      const index = this.owner.records.findIndex((item) => item.collection === row.collection && item.id === row.id);
      if (index >= 0) this.owner.records[index] = row; else this.owner.records.push(row);
    }
    return { meta: { changes: this.owner.deleteChanges } };
  }
}
class FakeD1 {
  records: Array<{ collection: string; id: string; merchant_id: string | null; payload: unknown }> = [];
  last: FakeStatement | null = null;
  deleteChanges = 1;
  batchCalls = 0;
  failGuard = false;
  batchedSql: string[] = [];
  prepare(sql: string) { return new FakeStatement(this, sql); }
  async batch(statements: FakeStatement[]) {
    this.batchCalls += 1;
    this.batchedSql = statements.map((statement) => statement.sql);
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

test('repository list always scopes merchant records when merchantId is supplied', async () => {
  const db = new FakeD1();
  db.records = [
    { collection: 'orders', id: 'o-a', merchant_id: 'merchant-a', payload: { id: 'o-a', merchantId: 'merchant-a' } },
    { collection: 'orders', id: 'o-b', merchant_id: 'merchant-b', payload: { id: 'o-b', merchantId: 'merchant-b' } },
  ];
  const repository = new D1Repository(db as unknown as D1Database);
  const rows = await repository.list<{ id: string }>('orders', 'merchant-a');
  assert.deepEqual(rows.map((row) => row.id), ['o-a']);
  assert.match(db.last?.sql ?? '', /merchant_id = \?2/);
  assert.deepEqual(db.last?.values, ['orders', 'merchant-a']);
});

test('repository delete includes merchant ownership in the SQL predicate', async () => {
  const db = new FakeD1();
  const repository = new D1Repository(db as unknown as D1Database);
  const deleted = await repository.delete('orders', 'order-from-other-tenant', 'merchant-a');
  assert.equal(deleted, true);
  assert.match(db.last?.sql ?? '', /id = \?2 AND merchant_id = \?3/);
  assert.deepEqual(db.last?.values, ['orders', 'order-from-other-tenant', 'merchant-a']);
});


test('repository persists related records through one D1 batch', async () => {
  const db = new FakeD1();
  const repository = new D1Repository(db as unknown as D1Database);
  await repository.putMany([
    { collection: 'customers', value: { id: 'customer-1', merchantId: 'merchant-a', createdAt: '2026-12-28T00:00:00.000Z' } },
    { collection: 'products', value: { id: 'product-1', merchantId: 'merchant-a' } },
    { collection: 'orders', value: { id: 'order-1', merchantId: 'merchant-a' } },
    { collection: 'auditLogs', value: { id: 'audit-1', merchantId: 'merchant-a' } },
  ]);
  assert.equal(db.batchCalls, 1);
  assert.deepEqual(db.records.map((row) => row.collection), ['customers', 'products', 'orders', 'auditLogs']);
  assert.ok(db.records.every((row) => row.merchant_id === 'merchant-a'));
});

test('repository skips empty D1 batches', async () => {
  const db = new FakeD1();
  const repository = new D1Repository(db as unknown as D1Database);
  await repository.putMany([]);
  assert.equal(db.batchCalls, 0);
});


test('repository compare-and-swap writes are guarded inside the same D1 batch', async () => {
  const db = new FakeD1();
  const repository = new D1Repository(db as unknown as D1Database);
  const previous = { id: 'product-1', merchantId: 'merchant-a', stock: 4 };
  const updated = { id: 'product-1', merchantId: 'merchant-a', stock: 2 };
  await repository.putMany([
    { collection: 'products', value: updated, expectedValue: previous },
    { collection: 'orders', value: { id: 'order-1', merchantId: 'merchant-a' } },
  ]);
  assert.equal(db.batchCalls, 1);
  assert.match(db.batchedSql[0], /^UPDATE app_records SET/);
  assert.match(db.batchedSql[1], /INSERT INTO transaction_guard.*changes\(\)/);
  assert.match(db.batchedSql[2], /DELETE FROM transaction_guard/);
  assert.match(db.batchedSql[3], /^INSERT INTO app_records/);
});


test('repository reports a concurrency conflict when the transaction guard rejects a stale write', async () => {
  const db = new FakeD1();
  db.failGuard = true;
  const repository = new D1Repository(db as unknown as D1Database);
  await assert.rejects(
    repository.putMany([{
      collection: 'products',
      value: { id: 'product-1', merchantId: 'merchant-a', stock: 2 },
      expectedValue: { id: 'product-1', merchantId: 'merchant-a', stock: 4 },
    }]),
    ConcurrentWriteError,
  );
});
