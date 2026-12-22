-- "My list" saved per customer (one mobile number = one customer), so it comes back
-- when the same number enters again on any device. Not synced to the panel (no ver).
-- Deleting a customer or a product removes its list lines.
CREATE TABLE customer_lists (
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty INTEGER CHECK (qty IS NULL OR (qty BETWEEN 1 AND 999)),
  added_at INTEGER NOT NULL,
  PRIMARY KEY (customer_id, product_id)
) STRICT;
