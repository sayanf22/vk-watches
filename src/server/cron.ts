/**
 * Cron (every 15 minutes, UTC). Keep each run small: 10 ms CPU on the free plan.
 */
import { runDue } from "./actions/money";
import type { Env, Scheduled } from "./cf";
import { LOCK_WINDOW_MAX } from "./limits";
import { r2Store } from "./r2";
import { Tx, VER } from "./tx";

/** Marks customer sessions whose 2 hours are over as ended (end_reason 'expired'). */
async function expireSessions(env: Env, now: number): Promise<void> {
  const due = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM sessions WHERE ended_at IS NULL AND expires_at IS NOT NULL AND expires_at <= ?1",
  )
    .bind(now)
    .first<{ n: number }>();
  if (!due?.n) return;
  const tx = new Tx(env.DB).bump();
  tx.add(
    `UPDATE sessions SET ended_at = expires_at, end_reason = 'expired', ver = ${VER}
     WHERE ended_at IS NULL AND expires_at IS NOT NULL AND expires_at <= ?1`,
    now,
  );
  await tx.run();
}

/**
 * Once a day (the 20:00-20:14 UTC run, 01:30 India time): deletes up to 50 photos that
 * no product uses and that are older than 1 day (a photo uploaded in a form that is
 * still open is newer than that; uploading an existing photo again renews its date).
 */
export async function cleanupMedia(env: Env, now: number): Promise<void> {
  const d = new Date(now);
  if (d.getUTCHours() !== 20 || d.getUTCMinutes() >= 15) return;
  // Every used photo id as one JSON value, so the database filters them out before the limit.
  // '/api/media/' is 11 characters, so the id starts at character 12.
  const used = await env.DB.prepare(
    "SELECT json_group_array(DISTINCT substr(j.value, 12)) AS ids FROM products, json_each(products.photos) AS j",
  ).first<{ ids: string }>();
  const { results: drop } = await env.MEDIA.prepare(
    `SELECT id, length(bytes) AS stored FROM photos
     WHERE created_at < ?1 AND id NOT IN (SELECT value FROM json_each(?2)) ORDER BY created_at LIMIT 50`,
  )
    .bind(now - 86_400_000, used?.ids ?? "[]")
    .all<{ id: string; stored: number }>();
  const store = drop.some((p) => !p.stored) ? r2Store(env) : null;
  const gone: string[] = [];
  let remote = 0;
  for (const p of drop) {
    if (p.stored) {
      gone.push(p.id);
    } else if (store && remote < 20) {
      // Each R2 delete is a subrequest; the free plan allows 50 per run.
      remote++;
      try {
        const res = await store.del(p.id);
        if (res.ok || res.status === 404) gone.push(p.id);
        await res.body?.cancel();
      } catch (e) {
        // It stays listed and is tried again the next day.
        console.error("R2 delete failed", p.id, e);
      }
    }
  }
  if (!gone.length) return;
  await env.MEDIA.batch(gone.map((x) => env.MEDIA.prepare("DELETE FROM photos WHERE id = ?1").bind(x)));
}

/**
 * Once a day (same run as cleanupMedia): deletes sign-in and access-code counters that are
 * not locked and whose window is over, so they would start again from zero anyway.
 */
export async function cleanupCounters(env: Env, now: number): Promise<void> {
  const d = new Date(now);
  if (d.getUTCHours() !== 20 || d.getUTCMinutes() >= 15) return;
  await env.DB.prepare("DELETE FROM auth_failures WHERE locked_until <= ?1 AND first_at < ?2")
    .bind(now, now - LOCK_WINDOW_MAX)
    .run();
}

/**
 * Once a day (same run as cleanupMedia): deletes password links that ran out and email_log rows
 * older than 30 days. `at` only picks the run; the deletes use the real clock, so a test run with
 * a future scheduled time never deletes links that still work.
 */
export async function cleanupLinks(env: Env, at: number, now: number): Promise<void> {
  const d = new Date(at);
  if (d.getUTCHours() !== 20 || d.getUTCMinutes() >= 15) return;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM password_tokens WHERE expires_at <= ?1").bind(now),
    env.DB.prepare("DELETE FROM email_log WHERE at < ?1 - 2592000000").bind(now),
  ]);
}

export async function handleScheduled(c: Scheduled, env: Env): Promise<void> {
  const now = Date.now();
  const at = c.scheduledTime || now;
  // Each job runs on its own, so one failure doesn't skip the others. The first error is
  // thrown at the end so the run still shows as failed.
  const jobs: [string, () => Promise<unknown>][] = [
    ["expire sessions", () => expireSessions(env, now)],
    // Due repeating money entries (max 20 per run, one batch).
    ["repeating entries", () => runDue(env, now)],
    ["photo clean-up", () => cleanupMedia(env, at)],
    ["counter clean-up", () => cleanupCounters(env, at)],
    ["link clean-up", () => cleanupLinks(env, at, now)],
  ];
  const errors: unknown[] = [];
  for (const [name, job] of jobs) {
    try {
      await job();
    } catch (e) {
      console.error(`Cron job failed: ${name}`, e);
      errors.push(e);
    }
  }
  if (errors.length) throw errors[0];
}
