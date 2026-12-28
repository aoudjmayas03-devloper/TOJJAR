-- TOJJAR Initial Database Schema (Cloudflare D1 / SQLite compatible)
-- Aligns with Section 9 of the TOJJAR Cahier des Charges (v1.0)
-- Every business entity is strictly scoped to merchant_id for multi-tenant isolation.

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  monthly_price_dzd INTEGER NOT NULL DEFAULT 0,
  max_products INTEGER,
  max_orders_per_month INTEGER,
  max_ai_drafts_per_month INTEGER,
  max_team_members INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS merchants (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  store_slug TEXT UNIQUE NOT NULL,
  store_tagline TEXT DEFAULT '',
  storefront_enabled INTEGER NOT NULL DEFAULT 1,
  default_wilaya TEXT DEFAULT 'Alger',
  default_delivery_fee_dzd INTEGER NOT NULL DEFAULT 500,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('ar', 'fr', 'en')),
  plan_id TEXT NOT NULL REFERENCES plans(id),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'employee', 'admin')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT,
  category TEXT NOT NULL DEFAULT 'Apparel',
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  sale_price_dzd INTEGER NOT NULL CHECK (sale_price_dzd >= 0),
  purchase_cost_dzd INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL DEFAULT 'Standard',
  color TEXT NOT NULL DEFAULT 'Black',
  color_hex TEXT NOT NULL DEFAULT '#1E293B',
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0)
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  wilaya TEXT NOT NULL DEFAULT '',
  commune TEXT DEFAULT '',
  address TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('instagram', 'facebook', 'whatsapp', 'storefront', 'manual', 'ai_draft')),
  status TEXT NOT NULL DEFAULT 'to_confirm' CHECK (status IN ('draft', 'to_confirm', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned')),
  payment_status TEXT NOT NULL DEFAULT 'pending_cod' CHECK (payment_status IN ('pending_cod', 'paid', 'refunded', 'unpaid')),
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'in_transit', 'delivered', 'failed', 'returned')),
  subtotal_dzd INTEGER NOT NULL DEFAULT 0,
  discount_dzd INTEGER NOT NULL DEFAULT 0,
  delivery_fee_dzd INTEGER NOT NULL DEFAULT 0,
  seller_shipping_cost_dzd INTEGER,
  total_dzd INTEGER NOT NULL DEFAULT 0,
  carrier TEXT DEFAULT '',
  tracking_code TEXT DEFAULT '',
  return_reason TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  product_variant_id TEXT REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  variant_label_snapshot TEXT DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_sale_price_dzd INTEGER NOT NULL,
  unit_cost_snapshot_dzd INTEGER
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('ads', 'packaging', 'shipping', 'software', 'returns', 'other')),
  amount_dzd INTEGER NOT NULL CHECK (amount_dzd >= 0),
  expense_date TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS delivery_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  carrier TEXT DEFAULT '',
  tracking_code TEXT DEFAULT '',
  note TEXT DEFAULT '',
  event_date TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_drafts (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  input_text TEXT NOT NULL,
  structured_result_json TEXT NOT NULL,
  confirmed_order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  actor_user_id TEXT,
  actor_name TEXT DEFAULT 'System',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_merchant ON products(merchant_id);
CREATE INDEX IF NOT EXISTS idx_customers_merchant_phone ON customers(merchant_id, phone);
CREATE INDEX IF NOT EXISTS idx_orders_merchant_status ON orders(merchant_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_merchant_created ON orders(merchant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_expenses_merchant_date ON expenses(merchant_id, expense_date);
CREATE INDEX IF NOT EXISTS idx_audit_merchant_created ON audit_logs(merchant_id, created_at);
