export type D1RecordWrite = {
  collection: string;
  value: { id: string; merchantId?: string; createdAt?: string };
  /** When supplied, the update succeeds only if the stored payload is unchanged. */
  expectedValue?: { id: string; merchantId?: string; createdAt?: string };
};

export class ConcurrentWriteError extends Error {
  constructor() {
    super('A record changed while this operation was being saved.');
    this.name = 'ConcurrentWriteError';
  }
}

export class D1Repository {
  constructor(private readonly db: D1Database) {}

  async get<T>(collection: string, id: string): Promise<T | null> {
    const row = await this.db.prepare(
      'SELECT payload FROM app_records WHERE collection = ?1 AND id = ?2'
    ).bind(collection, id).first<{ payload: string }>();
    return row ? JSON.parse(row.payload) as T : null;
  }

  async list<T>(collection: string, merchantId?: string): Promise<T[]> {
    const statement = merchantId
      ? this.db.prepare('SELECT payload FROM app_records WHERE collection = ?1 AND merchant_id = ?2 ORDER BY created_at DESC').bind(collection, merchantId)
      : this.db.prepare('SELECT payload FROM app_records WHERE collection = ?1 ORDER BY created_at DESC').bind(collection);
    const result = await statement.all<{ payload: string }>();
    return result.results.map((row) => JSON.parse(row.payload) as T);
  }

  private putStatement<T extends { id: string; merchantId?: string; createdAt?: string }>(collection: string, value: T) {
    return this.db.prepare(
      'INSERT INTO app_records (collection, id, merchant_id, payload, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, COALESCE(?5, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP) ON CONFLICT(collection, id) DO UPDATE SET merchant_id = excluded.merchant_id, payload = excluded.payload, updated_at = CURRENT_TIMESTAMP'
    ).bind(collection, value.id, value.merchantId ?? null, JSON.stringify(value), value.createdAt ?? null);
  }

  async put<T extends { id: string; merchantId?: string; createdAt?: string }>(collection: string, value: T): Promise<void> {
    await this.putStatement(collection, value).run();
  }

  /**
   * Save related records in one transactional D1 batch. For records with an
   * expectedValue, compare-and-swap prevents concurrent stock updates from
   * silently overwriting one another. A guard-table CHECK failure aborts the
   * whole batch, including the order/customer/audit writes.
   */
  async putMany(records: D1RecordWrite[]): Promise<void> {
    if (records.length === 0) return;
    const statements: D1PreparedStatement[] = [];
    for (const { collection, value, expectedValue } of records) {
      if (expectedValue) {
        statements.push(this.db.prepare(
          'UPDATE app_records SET merchant_id = ?1, payload = ?2, updated_at = CURRENT_TIMESTAMP WHERE collection = ?3 AND id = ?4 AND payload = ?5'
        ).bind(value.merchantId ?? null, JSON.stringify(value), collection, value.id, JSON.stringify(expectedValue)));
        const guardId = crypto.randomUUID();
        statements.push(this.db.prepare(
          'INSERT INTO transaction_guard (id, ok) VALUES (?1, changes())'
        ).bind(guardId));
        statements.push(this.db.prepare(
          'DELETE FROM transaction_guard WHERE id = ?1'
        ).bind(guardId));
      } else {
        statements.push(this.putStatement(collection, value));
      }
    }
    try {
      await this.db.batch(statements);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/transaction_guard|CHECK constraint failed/i.test(message)) throw new ConcurrentWriteError();
      throw error;
    }
  }

  async delete(collection: string, id: string, merchantId?: string): Promise<boolean> {
    const statement = merchantId
      ? this.db.prepare('DELETE FROM app_records WHERE collection = ?1 AND id = ?2 AND merchant_id = ?3').bind(collection, id, merchantId)
      : this.db.prepare('DELETE FROM app_records WHERE collection = ?1 AND id = ?2').bind(collection, id);
    const result = await statement.run();
    return (result.meta.changes ?? 0) > 0;
  }

  async consumeRateLimit(bucket: string, clientKey: string, windowStart: number, limit: number): Promise<boolean> {
    const row = await this.db.prepare(
      'INSERT INTO api_rate_limits (bucket, client_key, window_start, request_count) VALUES (?1, ?2, ?3, 1) ON CONFLICT(bucket, client_key, window_start) DO UPDATE SET request_count = request_count + 1 WHERE request_count < ?4 RETURNING request_count'
    ).bind(bucket, clientKey, windowStart, limit).first<{ request_count: number }>();
    return row !== null;
  }
}
