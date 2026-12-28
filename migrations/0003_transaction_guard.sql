-- Used by optimistic compare-and-swap writes in worker/repository.ts.
-- A failed comparison inserts ok=0 and the CHECK constraint aborts the D1 batch,
-- rolling back the stock update and the associated order/customer/audit writes.
CREATE TABLE IF NOT EXISTS transaction_guard (
  id TEXT PRIMARY KEY,
  ok INTEGER NOT NULL CHECK (ok = 1)
);
