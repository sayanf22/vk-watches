-- Structural seed only: no brands, products, customers, sales or demo logins.
-- Values mirror defaultSettings (src/lib/settings.ts), PM_ACCOUNT and
-- defaultMoneyCategories() (src/lib/admin/money.ts).

INSERT INTO meta (k, v) VALUES
  ('seq', 0),
  ('cat_seq', 0),
  ('sale_no', 1000),
  ('return_no', 0),
  ('product_no', 1000);

INSERT INTO settings (k, v) VALUES
  ('businessName', 'VK Watches'),
  ('phone', '8169506665'),
  ('whatsappUrl', 'https://wa.me/qr/TPQF6CLLGKROD1?s=p'),
  ('whatsappNumber', '8169506665'),
  ('email', 'vkwatches8@gmail.com');

-- Super Admin: no password hash yet. The first sign-in checks the
-- SUPER_ADMIN_INITIAL_PASSWORD secret and then stores the hash.
INSERT INTO users (id, role, name, login, pass_hash, active, created_at) VALUES
  ('super', 'super', 'Jash', 'vkwatches8@gmail.com', NULL, 1, CAST(unixepoch('subsec') * 1000 AS INTEGER));

-- Random starting codes; the Super Admin changes them in Access codes.
INSERT INTO access_codes (type, code) VALUES
  ('wholesale', 'VK' || upper(hex(randomblob(3)))),
  ('reseller', 'VK' || upper(hex(randomblob(3)))),
  ('regular', 'VK' || upper(hex(randomblob(3))));

INSERT INTO warehouses (id, name, place, created_at) VALUES
  ('wh1', 'Warehouse 1', '', 0),
  ('wh2', 'Warehouse 2', '', 0),
  ('wh3', 'Warehouse 3', '', 0);

INSERT INTO categories (id, name) VALUES
  ('cat-unisex', 'Unisex'),
  ('cat-men', 'Men'),
  ('cat-women', 'Women'),
  ('cat-premium-range', 'Premium Range');

INSERT INTO accounts (id, name, grp, opening_balance, active, created_at) VALUES
  ('acc-cash', 'Cash in hand', 'cash', 0, 1, 0),
  ('acc-bank', 'Bank account', 'bank', 0, 1, 0),
  ('acc-upi', 'UPI wallet', 'wallet', 0, 1, 0);

INSERT INTO payment_modes (id, name, active, account_id) VALUES
  ('pm-cash', 'Cash', 1, 'acc-cash'),
  ('pm-upi', 'UPI', 1, 'acc-upi'),
  ('pm-bank', 'Bank transfer', 1, 'acc-bank'),
  ('pm-card', 'Card', 1, 'acc-bank');

INSERT INTO money_categories (id, kind, name, system) VALUES
  ('mc-sales', 'income', 'Sales', 1),
  ('mc-other-income', 'income', 'Other income', 0),
  ('mc-stock', 'expense', 'Stock purchase', 0),
  ('mc-rent', 'expense', 'Rent', 0),
  ('mc-salary', 'expense', 'Salary', 0),
  ('mc-utilities', 'expense', 'Electricity & water', 0),
  ('mc-transport', 'expense', 'Transport', 0),
  ('mc-packaging', 'expense', 'Packaging', 0),
  ('mc-marketing', 'expense', 'Marketing', 0),
  ('mc-repairs', 'expense', 'Repairs', 0),
  ('mc-refunds', 'expense', 'Sales refunds', 1),
  ('mc-other', 'expense', 'Other', 0);
