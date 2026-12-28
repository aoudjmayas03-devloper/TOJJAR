import test from 'node:test';
import assert from 'node:assert/strict';
import { D1Repository } from './repository';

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
  async run() { this.owner.last = this; return { meta: { changes: this.owner.deleteChanges } }; }
}
class FakeD1 {
  records: Array<{ collection: string; id: string; merchant_id: string; payload: unknown }> = [];
  last: FakeStatement | null = null;
  deleteChanges = 1;
  prepare(sql: string) { return new FakeStatement(this, sql); }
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
