-- Deterministic relational smoke fixture for the ephemeral CI D1 database.
PRAGMA foreign_keys = ON;

INSERT INTO plans (id, name) VALUES ('ci-plan', 'CI smoke plan');
INSERT INTO merchants (id, business_name, store_slug, plan_id)
VALUES ('ci-merchant', 'CI Smoke Merchant', 'ci-smoke-merchant', 'ci-plan');
INSERT INTO users (id, merchant_id, full_name, email, password_hash)
VALUES ('ci-user', 'ci-merchant', 'CI User', 'ci-user@example.invalid', 'not-a-real-password-hash');
INSERT INTO products (id, merchant_id, name, sale_price_dzd)
VALUES ('ci-product', 'ci-merchant', 'CI Product', 1200);
INSERT INTO product_variants (id, product_id, stock_quantity)
VALUES ('ci-variant', 'ci-product', 7);
INSERT INTO customers (id, merchant_id, name, phone)
VALUES ('ci-customer', 'ci-merchant', 'CI Customer', '0000000000');
INSERT INTO orders (id, order_number, merchant_id, customer_id, subtotal_dzd, total_dzd)
VALUES ('ci-order', 'CI-0001', 'ci-merchant', 'ci-customer', 2400, 2400);
INSERT INTO order_items (id, order_id, product_id, product_variant_id, product_name_snapshot, quantity, unit_sale_price_dzd)
VALUES ('ci-item', 'ci-order', 'ci-product', 'ci-variant', 'CI Product', 2, 1200);

INSERT INTO app_records (collection, id, merchant_id, payload)
VALUES ('ci_smoke', 'ci-record', 'ci-merchant', '{"ok":true}');
INSERT INTO auth_users (email, user_id, merchant_id, password_hash)
VALUES ('ci-auth@example.invalid', 'ci-auth-user', 'ci-merchant', 'not-a-real-password-hash');
INSERT INTO auth_sessions (token_hash, user_id, merchant_id, expires_at)
VALUES ('ci-token-hash', 'ci-auth-user', 'ci-merchant', 4102444800);
INSERT INTO api_rate_limits (bucket, client_key, window_start, request_count)
VALUES ('ci-smoke', 'ci-client', 1, 1);

SELECT 'plans' AS table_name, COUNT(*) AS rows_found FROM plans WHERE id = 'ci-plan'
UNION ALL SELECT 'merchants', COUNT(*) FROM merchants WHERE id = 'ci-merchant'
UNION ALL SELECT 'users', COUNT(*) FROM users WHERE id = 'ci-user'
UNION ALL SELECT 'products', COUNT(*) FROM products WHERE id = 'ci-product'
UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants WHERE id = 'ci-variant'
UNION ALL SELECT 'customers', COUNT(*) FROM customers WHERE id = 'ci-customer'
UNION ALL SELECT 'orders', COUNT(*) FROM orders WHERE id = 'ci-order'
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items WHERE id = 'ci-item'
UNION ALL SELECT 'app_records', COUNT(*) FROM app_records WHERE id = 'ci-record'
UNION ALL SELECT 'auth_users', COUNT(*) FROM auth_users WHERE user_id = 'ci-auth-user'
UNION ALL SELECT 'auth_sessions', COUNT(*) FROM auth_sessions WHERE token_hash = 'ci-token-hash'
UNION ALL SELECT 'api_rate_limits', COUNT(*) FROM api_rate_limits WHERE bucket = 'ci-smoke';
