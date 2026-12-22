/**
 * Cron (every 15 minutes, UTC). Keep each run small: 10 ms CPU on the free plan.
 */
import type { Env, Scheduled } from "./cf";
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

/** Posts due repeating money entries. Filled in by stage 5 (FEAT-005). */
export async function runDueRecurring(env: Env, now: number): Promise<void> {
  void env;
  void now;
}

/** Deletes unused photos once a day. Filled in by stage 4 (FEAT-004). */
export async function cleanupMedia(env: Env, now: number): Promise<void> {
  void env;
  void now;
}

export async function handleScheduled(c: Scheduled, env: Env): Promise<void> {
  const now = Date.now();
  await expireSessions(env, now);
  await runDueRecurring(env, now);
  await cleanupMedia(env, now);
  void c;
}
