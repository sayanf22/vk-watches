/**
 * Customer access: POST /api/access/check, POST /api/access/enter, GET /api/access/session,
 * POST /api/access/logout. Codes never leave the server; wrong codes lock the IP (IPv6: its /64) for a while.
 */
import type { Env } from "../cf";
import { ApiError, clearCookie, clientIp, clientKey, CUSTOMER_COOKIE, json, readJson, setCookie } from "../http";
import { check, clear, COUNT_SQL, countParams, fail, LOCKS, rate } from "../limits";
import { createSession, CUSTOMER_SESSION_MS, endedWhy, endSession, getCustomer, isLive } from "../session";
import { Tx, VER } from "../tx";
import { mobile, str } from "../validate";

/** Same rule as normaliseCode() in src/lib/access.ts. */
const normaliseCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);

const locked = (seconds: number) => json({ ok: false, reason: "locked", retryInSeconds: seconds }, 429);

async function codeType(env: Env, raw: unknown): Promise<string | null> {
  const code = normaliseCode(typeof raw === "string" ? raw : "");
  if (code.length < 2) return null;
  const row = await env.DB.prepare("SELECT type FROM access_codes WHERE code = ?1").bind(code).first<{ type: string }>();
  return row?.type ?? null;
}

/** Rate limit + lock check shared by check and enter. Returns a response when blocked. */
async function guard(env: Env, k: string, now: number): Promise<Response | null> {
  if (!(await rate(env.ACCESS_LIMIT, k))) return locked(60);
  const wait = await check(env.DB, [`code:${k}`, `code-hour:${k}`, `enter:${k}`], now);
  return wait ? locked(wait) : null;
}

/** Counts a wrong code. Returns seconds locked, or null. */
async function wrongCode(env: Env, k: string, now: number): Promise<number | null> {
  const [a, b] = await Promise.all([
    fail(env.DB, `code:${k}`, LOCKS.code, now),
    fail(env.DB, `code-hour:${k}`, LOCKS.codeHour, now),
  ]);
  const wait = Math.max(a ?? 0, b ?? 0);
  return wait || null;
}

async function checkCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req, 2048);
  const k = clientKey(req);
  const now = Date.now();
  const blocked = await guard(env, k, now);
  if (blocked) return blocked;
  if (await codeType(env, body.code)) {
    await clear(env.DB, `code:${k}`);
    return json({ ok: true });
  }
  const wait = await wrongCode(env, k, now);
  return wait ? locked(wait) : json({ ok: false, reason: "invalid" });
}

async function enter(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req, 4096);
  const ip = clientIp(req);
  const k = clientKey(req);
  const now = Date.now();
  const blocked = await guard(env, k, now);
  if (blocked) return blocked;
  const type = await codeType(env, body.code);
  if (!type) {
    const wait = await wrongCode(env, k, now);
    if (wait) return locked(wait);
    throw new ApiError(400, "That code isn't valid any more. Enter it again.", { reason: "code" });
  }
  const name = str(body.name, "Your name", 2, 60);
  const mob = mobile(body.mobile);

  // One mobile = one customer. A returning customer keeps their saved name.
  const tx = new Tx(env.DB).bump();
  tx.add(
    `INSERT INTO customers (id, name, mobile, type, kind, created_at, last_seen_at, visits, source, ver)
     VALUES (?1, ?2, ?3, ?4, 'individual', ?5, ?5, 1, 'access', ${VER})
     ON CONFLICT(mobile) DO UPDATE SET last_seen_at = excluded.last_seen_at, visits = visits + 1, ver = excluded.ver`,
    crypto.randomUUID(), name, mob, type, now,
  );
  // One live session per customer: a new entry replaces the old one.
  tx.add(
    `UPDATE sessions SET ended_at = ?1, end_reason = 'logout', ver = ${VER}
     WHERE kind = 'customer' AND ended_at IS NULL AND customer_id = (SELECT id FROM customers WHERE mobile = ?2)`,
    now, mob,
  );
  const s = await createSession(tx, "customer", { customerMobile: mob, customerType: type, name, expiresAt: now + CUSTOMER_SESSION_MS, ip }, now);
  const nameAt = tx.add("SELECT name, id FROM customers WHERE mobile = ?1", mob);
  tx.add("DELETE FROM auth_failures WHERE key = ?1", `code:${k}`);
  // Every entry writes several rows: 30 entries per IP in 15 minutes, then a 15-minute wait.
  tx.add(COUNT_SQL, ...countParams(`enter:${k}`, LOCKS.enter, now));
  tx.audit({ userId: null, byLine: name }, "access.enter", s.id, { type }, ip);
  const results = await tx.run();
  const c = results[nameAt].results[0] as { name: string; id: string };

  return json(
    { name: c.name, startedAt: s.startedAt, expiresAt: s.expiresAt, sessionId: s.id },
    200,
    { "set-cookie": setCookie(CUSTOMER_COOKIE, s.token) },
  );
}

async function session(req: Request, env: Env): Promise<Response> {
  const s = await getCustomer(env, req);
  if (s && isLive(s)) {
    return json({ session: { name: s.name, startedAt: s.started_at, expiresAt: s.expires_at ?? 0, sessionId: s.id } });
  }
  return json({ session: null, ended: endedWhy(s) });
}

async function logout(req: Request, env: Env): Promise<Response> {
  const s = await getCustomer(env, req);
  if (s && isLive(s)) {
    const tx = new Tx(env.DB).bump();
    endSession(tx, s.id, "logout");
    await tx.run();
  }
  return json({ ok: true }, 200, { "set-cookie": clearCookie(CUSTOMER_COOKIE) });
}

export const accessRoutes = {
  "POST /api/access/check": checkCode,
  "POST /api/access/enter": enter,
  "GET /api/access/session": session,
  "POST /api/access/logout": logout,
};
