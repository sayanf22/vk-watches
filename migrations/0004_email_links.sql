-- Email links: Forgot password, invites and reset links sent by the Super Admin.
-- Only the SHA-256 of a link's token is stored. A person has at most one working link;
-- it is deleted when used, when their password changes, or when the login is turned off,
-- renamed or deleted (ON DELETE CASCADE covers deletes). Not synced to the panel (no ver).
-- kind: 'reset' = Forgot password (60 minutes), 'admin' = sent by the Super Admin (72 hours).
CREATE TABLE password_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reset','admin')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX password_tokens_user ON password_tokens(user_id);
CREATE INDEX password_tokens_expires ON password_tokens(expires_at);

-- Every email the Worker tries to send (ok = 1 when Resend accepted it), so daily caps
-- can be counted and failures looked up. No addresses or contents are kept.
CREATE TABLE email_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('reset','invite','link','changed')),
  user_id TEXT,
  ok INTEGER NOT NULL DEFAULT 0,
  status INTEGER
) STRICT;
CREATE INDEX email_log_at ON email_log(at);

-- Invites: when the Super Admin sent the invite, and when it was used to set a password.
ALTER TABLE users ADD COLUMN invited_at INTEGER;
ALTER TABLE users ADD COLUMN invite_used_at INTEGER;

-- The name a customer typed in this visit (shown to them). sessions.name and customers.name
-- keep the saved name the panel shows.
ALTER TABLE sessions ADD COLUMN typed_name TEXT;

-- Admin sessions now end 30 days after sign-in: give open ones that had no end one.
UPDATE sessions SET expires_at = started_at + 2592000000
WHERE kind <> 'customer' AND ended_at IS NULL AND expires_at IS NULL;
