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
 * still open is newer than that).
 */
export async function cleanupMedia(env: Env, now: number): Promise<void> {
  const d = new Date(now);
  if (d.getUTCHours() !== 20 || d.getUTCMinutes() >= 15) return;
  const [used, old] = await Promise.all([
    // '/api/media/' is 11 characters, so the id starts at character 12.
    env.DB.prepare("SELECT DISTINCT substr(j.value, 12) AS id FROM products, json_each(products.photos) AS j").all<{ id: string }>(),
    env.MEDIA.prepare("SELECT id, length(bytes) AS stored FROM photos WHERE created_at < ?1 ORDER BY created_at LIMIT 200")
      .bind(now - 86_400_000)
      .all<{ id: string; stored: number }>(),
  ]);
  const keep = new Set(used.results.map((r) => r.id));
  const drop = old.results.filter((r) => !keep.has(r.id)).slice(0, 50);
  const store = drop.some((p) => !p.stored) ? r2Store(env) : null;
  const gone: string[] = [];
  let remote = 0;
  for (const p of drop) {
    if (p.stored) {
      gone.push(p.id);
    } else if (store && remote < 20) {
      // Each R2 delete is a subrequest; the free plan allows 50 per run.
      remote++;
      const res = await store.del(p.id);
      if (res.ok || res.status === 404) gone.push(p.id);
      await res.body?.cancel();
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

export async function handleScheduled(c: Scheduled, env: Env): Promise<void> {
  const now = Date.now();
  await expireSessions(env, now);
  // Due repeating money entries (max 20 per run, one batch).
  await runDue(env, now);
  await cleanupMedia(env, c.scheduledTime || now);
  await cleanupCounters(env, c.scheduledTime || now);
}
