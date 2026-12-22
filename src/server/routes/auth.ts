/**
 * Admin sign-in: POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me,
 * POST /api/auth/password (change your own password).
 */
import { audit } from "../audit";
import type { Env } from "../cf";
import { DUMMY_HASH, hashPassword, hmacSha256, sameBytes, verifyPassword } from "../crypto";
import { ADMIN_COOKIE, ApiError, clearCookie, clientIp, clientKey, json, readJson, setCookie } from "../http";
import { check, fail, LOCKS, rate } from "../limits";
import { createSession, endSession, getAdmin, type AdminCtx, type AdminRole } from "../session";
import { Tx, VER } from "../tx";
import { bool, str } from "../validate";

const WRONG = "Wrong login ID or password.";
const tooMany = (seconds: number) =>
  new ApiError(429, `Too many tries. Wait ${seconds} seconds and try again.`, { retryInSeconds: seconds });

interface UserRow {
  id: string;
  role: AdminRole;
  name: string;
  login: string;
  pass_hash: string | null;
  active: number;
}

export function pepperOf(env: Env): string {
  if (!env.PASSWORD_PEPPER) throw new ApiError(500, "Sign-in is not set up yet. The PASSWORD_PEPPER secret is missing.");
  return env.PASSWORD_PEPPER;
}

/**
 * Checks a password against a user row. A Super Admin without a hash yet is checked
 * against the SUPER_ADMIN_INITIAL_PASSWORD secret; `rehash` then holds the hash to store.
 */
async function checkPassword(env: Env, user: UserRow | null, pw: string): Promise<{ ok: boolean; rehash?: string }> {
  const pepper = pepperOf(env);
  if (user?.pass_hash) return { ok: await verifyPassword(pw, user.pass_hash, pepper) };
  if (user && user.role === "super" && env.SUPER_ADMIN_INITIAL_PASSWORD) {
    const [a, b] = await Promise.all([hmacSha256(pepper, pw), hmacSha256(pepper, env.SUPER_ADMIN_INITIAL_PASSWORD)]);
    if (!sameBytes(a, b)) return { ok: false };
    return { ok: true, rehash: await hashPassword(pw, pepper) };
  }
  // Unknown login (or no password set): same work as a real check, same answer.
  await verifyPassword(pw, DUMMY_HASH, pepper);
  return { ok: false };
}

const meOf = (a: AdminCtx) => ({
  sessionId: a.sessionId,
  role: a.role,
  name: a.name,
  memberId: a.role === "super" ? undefined : a.userId,
  login: a.login,
});

async function login(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req, 4096);
  const loginId = str(body.login, "Login ID", 1, 100).toLowerCase();
  const password = str(body.password, "Password", 1, 200, false);
  const ip = clientIp(req);
  const k = clientKey(req);
  const now = Date.now();
  // Per login *and* IP (IPv6: per /64): the Super Admin login is public, so a lock on the login
  // alone would let anyone keep it locked. The per-IP lock still caps guesses from one place.
  const kLogin = `login:${loginId}|${k}`;
  const kIp = `login-ip:${k}`;

  if (!(await rate(env.LOGIN_LIMIT, k))) throw tooMany(60);
  const locked = await check(env.DB, [kLogin, kIp], now);
  if (locked) throw tooMany(locked);

  const user = await env.DB.prepare("SELECT id, role, name, login, pass_hash, active FROM users WHERE login = ?1")
    .bind(loginId)
    .first<UserRow>();
  const res = await checkPassword(env, user, password);

  if (!res.ok) {
    const [a, b] = await Promise.all([fail(env.DB, kLogin, LOCKS.login, now), fail(env.DB, kIp, LOCKS.loginIp, now)]);
    await audit(env.DB, { actor: user ? { userId: user.id, byLine: "" } : null, action: "login.fail", target: loginId, ip });
    const wait = Math.max(a ?? 0, b ?? 0);
    if (wait) throw tooMany(wait);
    throw new ApiError(401, WRONG);
  }
  const u = user!;
  if (!u.active) throw new ApiError(403, "This login is turned off. Ask the Super Admin to turn it on.");

  const tx = new Tx(env.DB).bump();
  if (res.rehash) tx.add(`UPDATE users SET pass_hash = ?1, ver = ${VER} WHERE id = ?2 AND pass_hash IS NULL`, res.rehash, u.id);
  tx.add(`UPDATE users SET last_login_at = ?1, ver = ${VER} WHERE id = ?2`, now, u.id);
  const s = await createSession(tx, u.role, { userId: u.id, name: u.name, ip }, now);
  tx.add("DELETE FROM auth_failures WHERE key = ?1", kLogin);
  const byLine = `${u.name} (${u.role === "super" ? "Super Admin" : u.role === "staff" ? "Staff" : "Accounts"})`;
  tx.audit({ userId: u.id, byLine }, "login", u.id, res.rehash ? { first: true } : undefined, ip);
  await tx.run();

  return json(
    meOf({ sessionId: s.id, role: u.role, name: u.name, userId: u.id, login: u.login, byLine }),
    200,
    { "set-cookie": setCookie(ADMIN_COOKIE, s.token) },
  );
}

async function logout(req: Request, env: Env): Promise<Response> {
  const a = await getAdmin(env, req);
  if (a) {
    const tx = new Tx(env.DB).bump();
    endSession(tx, a.sessionId, "logout");
    tx.audit({ userId: a.userId, byLine: a.byLine }, "logout", a.sessionId, undefined, clientIp(req));
    await tx.run();
  }
  return json({ ok: true }, 200, { "set-cookie": clearCookie(ADMIN_COOKIE) });
}

async function me(req: Request, env: Env): Promise<Response> {
  const a = await getAdmin(env, req);
  if (!a) throw new ApiError(401, "Please sign in.");
  return json(meOf(a));
}

async function password(req: Request, env: Env): Promise<Response> {
  const a = await getAdmin(env, req);
  if (!a) throw new ApiError(401, "Please sign in.");
  const body = await readJson(req, 4096);
  const current = str(body.current, "Current password", 1, 200, false);
  const next = str(body.next, "New password", 8, 200, false);
  const logoutOthers = body.logoutOthers === undefined ? false : bool(body.logoutOthers, "Log out my other devices");
  const ip = clientIp(req);
  const now = Date.now();
  const kLogin = `login:${a.login}`;

  const locked = await check(env.DB, [kLogin], now);
  if (locked) throw tooMany(locked);
  const user = await env.DB.prepare("SELECT id, role, name, login, pass_hash, active FROM users WHERE id = ?1")
    .bind(a.userId)
    .first<UserRow>();
  const res = await checkPassword(env, user, current);
  if (!res.ok) {
    const wait = await fail(env.DB, kLogin, LOCKS.login, now);
    if (wait) throw tooMany(wait);
    throw new ApiError(400, "Your current password is wrong.");
  }

  const hash = await hashPassword(next, pepperOf(env));
  const tx = new Tx(env.DB).bump();
  tx.add(`UPDATE users SET pass_hash = ?1, ver = ${VER} WHERE id = ?2`, hash, a.userId);
  if (logoutOthers) {
    tx.add(
      `UPDATE sessions SET ended_at = ?1, end_reason = 'logout', ver = ${VER} WHERE user_id = ?2 AND id <> ?3 AND ended_at IS NULL`,
      now, a.userId, a.sessionId,
    );
  }
  tx.add("DELETE FROM auth_failures WHERE key = ?1", kLogin);
  tx.audit({ userId: a.userId, byLine: a.byLine }, "password.change", a.userId, { logoutOthers }, ip);
  await tx.run();
  return json({ ok: true });
}

export const authRoutes = {
  "POST /api/auth/login": login,
  "POST /api/auth/logout": logout,
  "GET /api/auth/me": me,
  "POST /api/auth/password": password,
};
