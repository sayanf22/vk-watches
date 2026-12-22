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
  login: { max: 5, windowMs: 15 * MIN, lockMs: 5 * MIN },
  loginIp: { max: 20, windowMs: 15 * MIN, lockMs: 15 * MIN },
  code: { max: 5, windowMs: 15 * MIN, lockMs: MIN },
  codeHour: { max: 20, windowMs: 60 * MIN, lockMs: 15 * MIN },
} as const;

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
  // ?1 key, ?2 now, ?3 max, ?4 window start, ?5 lock until
  const fresh = "first_at < ?4";
  const next = `(CASE WHEN ${fresh} THEN 1 ELSE count + 1 END)`;
  const row = await db
    .prepare(
      `INSERT INTO auth_failures (key, count, first_at, locked_until)
       VALUES (?1, CASE WHEN ?3 <= 1 THEN 0 ELSE 1 END, ?2, CASE WHEN ?3 <= 1 THEN ?5 ELSE 0 END)
       ON CONFLICT(key) DO UPDATE SET
         locked_until = CASE WHEN ${next} >= ?3 THEN ?5 ELSE locked_until END,
         first_at = CASE WHEN ${fresh} OR ${next} >= ?3 THEN ?2 ELSE first_at END,
         count = CASE WHEN ${next} >= ?3 THEN 0 ELSE ${next} END
       RETURNING locked_until`,
    )
    .bind(key, now, rule.max, now - rule.windowMs, now + rule.lockMs)
    .first<{ locked_until: number }>();
  return row && row.locked_until > now ? secondsLeft(row.locked_until, now) : null;
}

export async function clear(db: D1Database, key: string): Promise<void> {
  await db.prepare("DELETE FROM auth_failures WHERE key = ?1").bind(key).run();
}
