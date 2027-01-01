/**
 * Brute-force protection.
 * 1. Rate limiting bindings (LOGIN_LIMIT, ACCESS_LIMIT) per IP. Approximate; a missing
 *    or failing binding counts as allowed.
 * 2. D1 counters in auth_failures: N failures within a window lock the key for a while.
 */
import type { D1Database, RateLimit } from "./cf";

const MIN = 60_000;

/** Lockout rules. key prefix -> failures allowed in window -> lock length. */
export const LOCKS = {
  /** One login from one IP (IPv6: /64). Short lock, so a typo-prone owner isn't kept out long. */
  login: { max: 5, windowMs: 15 * MIN, lockMs: 5 * MIN },
  /** One IP trying many logins (spraying one password over many IDs). */
  loginIp: { max: 20, windowMs: 15 * MIN, lockMs: 15 * MIN },
  /**
   * One login from all IPs together: caps distributed guessing at under 30 per hour (about 700 a
   * day at most). Browsers with that login's device cookie are not stopped by this lock (routes/auth.ts).
   */
  loginAll: { max: 30, windowMs: 60 * MIN, lockMs: 60 * MIN },
  code: { max: 5, windowMs: 15 * MIN, lockMs: MIN },
  codeHour: { max: 20, windowMs: 60 * MIN, lockMs: 15 * MIN },
  /** Successful customer entries per IP (each writes several rows), with or without the rate-limit binding. */
  enter: { max: 30, windowMs: 15 * MIN, lockMs: 15 * MIN },
  /**
   * "My list" changes, and whole-list replacements (up to 30 lines each), per IP. They bound the
   * D1 rows one visitor can write; the lock is as long as the window so the max holds per window.
   */
  list: { max: 200, windowMs: 15 * MIN, lockMs: 15 * MIN },
  listReplace: { max: 10, windowMs: 15 * MIN, lockMs: 15 * MIN },
  /** Forgot password requests for one email, counted for every request (known email or not). */
  forgot: { max: 3, windowMs: 60 * MIN, lockMs: 60 * MIN },
  /** Forgot password requests from one IP. */
  forgotIp: { max: 10, windowMs: 60 * MIN, lockMs: 60 * MIN },
  /** Wrong, expired or used password links from one IP. */
  link: { max: 10, windowMs: 15 * MIN, lockMs: 15 * MIN },
  /** Emails the Super Admin sends to one login (invites and reset links). */
  mailUser: { max: 5, windowMs: 60 * MIN, lockMs: 60 * MIN },
} as const;

/** The longest window above; auth_failures rows older than this and not locked are spent. */
export const LOCK_WINDOW_MAX = 60 * MIN;

export type LockRule = (typeof LOCKS)[keyof typeof LOCKS];

export async function rate(limiter: RateLimit | undefined, key: string): Promise<boolean> {
  if (!limiter) return true;
  try {
    return (await limiter.limit({ key })).success;
  } catch {
    return true;
  }
}

const secondsLeft = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / 1000));

/** Seconds until the most locked of these keys opens again, or null when none is locked. One query. */
export async function check(db: D1Database, keys: string[], now = Date.now()): Promise<number | null> {
  const marks = keys.map((_, i) => `?${i + 2}`).join(", ");
  const row = await db
    .prepare(`SELECT MAX(locked_until) AS until FROM auth_failures WHERE locked_until > ?1 AND key IN (${marks})`)
    .bind(now, ...keys)
    .first<{ until: number | null }>();
  return row?.until ? secondsLeft(row.until, now) : null;
}

/**
 * Counts one failure for key. When the count reaches the rule's max inside its window,
 * the key is locked for lockMs and the count starts again. Returns seconds locked, or null.
 */
export async function fail(db: D1Database, key: string, rule: LockRule, now = Date.now()): Promise<number | null> {
  const row = await db
    .prepare(COUNT_SQL)
    .bind(...countParams(key, rule, now))
    .first<{ locked_until: number }>();
  return row && row.locked_until > now ? secondsLeft(row.locked_until, now) : null;
}

// ?1 key, ?2 now, ?3 max, ?4 window start, ?5 lock until
const FRESH = "first_at < ?4";
const NEXT = `(CASE WHEN ${FRESH} THEN 1 ELSE count + 1 END)`;
/** Counts one event for a key (see fail()); also usable inside a Tx batch with countParams(). */
export const COUNT_SQL = `INSERT INTO auth_failures (key, count, first_at, locked_until)
       VALUES (?1, CASE WHEN ?3 <= 1 THEN 0 ELSE 1 END, ?2, CASE WHEN ?3 <= 1 THEN ?5 ELSE 0 END)
       ON CONFLICT(key) DO UPDATE SET
         locked_until = CASE WHEN ${NEXT} >= ?3 THEN ?5 ELSE locked_until END,
         first_at = CASE WHEN ${FRESH} OR ${NEXT} >= ?3 THEN ?2 ELSE first_at END,
         count = CASE WHEN ${NEXT} >= ?3 THEN 0 ELSE ${NEXT} END
       RETURNING locked_until`;

export const countParams = (key: string, rule: LockRule, now: number) => [key, now, rule.max, now - rule.windowMs, now + rule.lockMs];

export async function clear(db: D1Database, key: string): Promise<void> {
  await db.prepare("DELETE FROM auth_failures WHERE key = ?1").bind(key).run();
}
