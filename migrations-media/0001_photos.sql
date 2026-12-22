-- VK Watches media database (vk-watches-media): product photos.
-- id = SHA-256 hex of the bytes, so the same photo is stored once.

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL CHECK (mime IN ('image/webp', 'image/jpeg')),
  bytes BLOB NOT NULL,
  size INTEGER NOT NULL CHECK (size > 0 AND size <= 1500000),
  created_at INTEGER NOT NULL
) STRICT;
