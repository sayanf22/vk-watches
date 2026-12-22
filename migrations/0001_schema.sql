-- VK Watches main database (vk-watches-db).
-- Every table that the admin panel syncs has `ver` (the meta 'seq' value of the
-- write that last touched the row) and an index on (ver, id).
-- Money is stored in whole rupees (INTEGER). Times are epoch milliseconds (INTEGER).

CREATE TABLE meta (
  k TEXT PRIMARY KEY,
  v INTEGER NOT NULL
) STRICT;

CREATE TABLE settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  ver INTEGER NOT NULL DEFAULT 0,
  id TEXT GENERATED ALWAYS AS (k) VIRTUAL
) STRICT;
CREATE INDEX settings_ver ON settings(ver, id);

CREATE TABLE access_codes (
  type TEXT PRIMARY KEY CHECK (type IN ('wholesale', 'reseller', 'regular')),
  code TEXT NOT NULL UNIQUE,
  ver INTEGER NOT NULL DEFAULT 0,
  id TEXT GENERATED ALWAYS AS (type) VIRTUAL
) STRICT;
CREATE INDEX access_codes_ver ON access_codes(ver, id);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('super', 'staff', 'accounts')),
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  pass_hash TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0,
  last_login_at INTEGER,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX users_ver ON users(ver, id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('customer', 'super', 'staff', 'accounts')),
  user_id TEXT,
  customer_id TEXT,
  customer_type TEXT,
  name TEXT NOT NULL DEFAULT '',
  mobile TEXT,
  started_at INTEGER NOT NULL,
  expires_at INTEGER,
  ended_at INTEGER,
  end_reason TEXT CHECK (end_reason IS NULL OR end_reason IN ('logout', 'expired', 'admin')),
  ip TEXT,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX sessions_ver ON sessions(ver, id);
CREATE INDEX sessions_open ON sessions(ended_at, expires_at);
CREATE INDEX sessions_customer ON sessions(customer_id);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE auth_failures (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  first_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  user_id TEXT,
  by_line TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  ip TEXT
) STRICT;

-- id = tbl || ':' || row_id
CREATE TABLE tombstones (
  id TEXT PRIMARY KEY,
  tbl TEXT NOT NULL,
  row_id TEXT NOT NULL,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX tombstones_ver ON tombstones(ver, id);

CREATE TABLE warehouses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX warehouses_ver ON warehouses(ver, id);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX categories_ver ON categories(ver, id);

CREATE TABLE brands (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX brands_ver ON brands(ver, id);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  grp TEXT NOT NULL CHECK (grp IN ('cash', 'bank', 'wallet', 'card')),
  opening_balance INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX accounts_ver ON accounts(ver, id);

CREATE TABLE payment_modes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1,
  account_id TEXT REFERENCES accounts(id),
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX payment_modes_ver ON payment_modes(ver, id);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  brand_id TEXT NOT NULL REFERENCES brands(id),
  category_ids TEXT NOT NULL DEFAULT '[]',
  price_wholesale INTEGER NOT NULL CHECK (price_wholesale > 0),
  price_reseller INTEGER NOT NULL CHECK (price_reseller > 0),
  price_regular INTEGER NOT NULL CHECK (price_regular > 0),
  photos TEXT NOT NULL DEFAULT '[]',
  specs TEXT NOT NULL DEFAULT '[]',
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX products_ver ON products(ver, id);

-- id = product_id || '|' || warehouse_id
CREATE TABLE stock (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  qty INTEGER NOT NULL,
  ver INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT stock_nonneg CHECK (qty >= 0),
  UNIQUE (product_id, warehouse_id)
) STRICT;
CREATE INDEX stock_ver ON stock(ver, id);
CREATE INDEX stock_product ON stock(product_id);

CREATE TABLE stock_moves (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  qty INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('added', 'removed', 'sale', 'return', 'moved-in', 'moved-out', 'adjusted')),
  by_line TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX stock_moves_ver ON stock_moves(ver, id);
CREATE INDEX stock_moves_at ON stock_moves(at);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL UNIQUE CHECK (length(mobile) = 10),
  type TEXT NOT NULL CHECK (type IN ('wholesale', 'reseller', 'regular')),
  kind TEXT NOT NULL DEFAULT 'individual' CHECK (kind IN ('individual', 'business')),
  business_name TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  last_seen_at INTEGER,
  visits INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('access', 'admin')),
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX customers_ver ON customers(ver, id);

CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  no INTEGER NOT NULL UNIQUE,
  at INTEGER NOT NULL,
  customer_id TEXT REFERENCES customers(id),
  customer_name TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  customer_type TEXT NOT NULL CHECK (customer_type IN ('wholesale', 'reseller', 'regular')),
  items TEXT NOT NULL DEFAULT '[]',
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'unpaid')),
  payment_mode_id TEXT,
  paid_at INTEGER,
  note TEXT NOT NULL DEFAULT '',
  by_line TEXT NOT NULL DEFAULT '',
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX sales_ver ON sales(ver, id);
CREATE INDEX sales_customer ON sales(customer_id);

CREATE TABLE returns (
  id TEXT PRIMARY KEY,
  no INTEGER NOT NULL UNIQUE,
  at INTEGER NOT NULL,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  items TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL DEFAULT '',
  refund_mode_id TEXT,
  by_line TEXT NOT NULL DEFAULT '',
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX returns_ver ON returns(ver, id);
CREATE INDEX returns_sale ON returns(sale_id);

CREATE TABLE money_categories (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  name TEXT NOT NULL,
  system INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX money_categories_ver ON money_categories(ver, id);

CREATE TABLE txns (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  to_account_id TEXT REFERENCES accounts(id),
  category_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'sale', 'refund', 'recurring')),
  sale_id TEXT,
  return_id TEXT,
  recurring_id TEXT,
  occurrence TEXT,
  by_line TEXT NOT NULL DEFAULT '',
  ver INTEGER NOT NULL DEFAULT 0,
  CHECK (kind <> 'transfer' OR (to_account_id IS NOT NULL AND to_account_id <> account_id))
) STRICT;
CREATE INDEX txns_ver ON txns(ver, id);
CREATE INDEX txns_account ON txns(account_id);
CREATE UNIQUE INDEX txns_sale_once ON txns(sale_id) WHERE source = 'sale';
CREATE UNIQUE INDEX txns_refund_once ON txns(return_id) WHERE source = 'refund';
CREATE UNIQUE INDEX txns_occurrence_once ON txns(occurrence) WHERE occurrence IS NOT NULL;

CREATE TABLE recurring (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  to_account_id TEXT REFERENCES accounts(id),
  category_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  repeat TEXT NOT NULL CHECK (repeat IN ('weekly', 'monthly', 'yearly')),
  next_at INTEGER NOT NULL,
  anchor_day INTEGER NOT NULL,
  end_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  by_line TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX recurring_ver ON recurring(ver, id);
CREATE INDEX recurring_due ON recurring(active, next_at);

-- id = money category id, or 'total' for the overall monthly budget
CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  amount INTEGER NOT NULL CHECK (amount > 0),
  ver INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX budgets_ver ON budgets(ver, id);
