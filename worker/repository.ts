export type D1RecordWrite = {
  collection: string;
  value: { id: string; merchantId?: string; createdAt?: string };
};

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
   * Persist a related group of records in one D1 batch. D1 executes batch
   * statements transactionally, so an order cannot be saved without its
   * associated customer/product snapshots/audit record if any statement fails.
   */
  async putMany(records: D1RecordWrite[]): Promise<void> {
    if (records.length === 0) return;
    await this.db.batch(records.map(({ collection, value }) => this.putStatement(collection, value)));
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
