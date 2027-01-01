/**
 * Admin sign-in: POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me,
 * POST /api/auth/password (change your own password).
 */
import { ADMIN_SESSION_MS, PASSWORD_MIN } from "../../lib/admin/model";
import { audit } from "../audit";
import type { Env } from "../cf";
import { DUMMY_HASH, hashPassword, hmacSha256, sameBytes, verifyPassword } from "../crypto";
import {
  ADMIN_COOKIE,
  ApiError,
  clearCookie,
  clientIp,
  clientKey,
  DEVICE_COOKIE,
  json,
  parseCookies,
  readJson,
  setCookie,
  setDeviceCookie,
} from "../http";
import { check, fail, LOCKS, rate } from "../limits";
import { createSession, endSession, getAdmin, type AdminCtx, type AdminRole } from "../session";
import { Tx, VER } from "../tx";
import { bool, str } from "../validate";

const WRONG = "Wrong login ID or password.";
export const tooMany = (seconds: number) =>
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
  // Across all IPs: caps online guessing against one login however many addresses are used.
  // A browser holding this login's device cookie (signed in here before) is not stopped by it,
  // so an attacker can't keep the real owner out; the two locks above still apply to it.
  const kAll = `login-all:${loginId}`;

  if (!(await rate(env.LOGIN_LIMIT, k))) throw tooMany(60);
  const user = await env.DB.prepare("SELECT id, role, name, login, pass_hash, active FROM users WHERE login = ?1")
    .bind(loginId)
    .first<UserRow>();
  const trusted = !!user && (await trustedDevice(env, req, user, now));
  const locked = await check(env.DB, trusted ? [kLogin, kIp] : [kLogin, kIp, kAll], now);
  if (locked) throw tooMany(locked);

  const res = await checkPassword(env, user, password);

  if (!res.ok) {
    // Every wrong guess counts towards the cross-IP cap, also from a trusted browser.
    const [a, b, c] = await Promise.all([
      fail(env.DB, kLogin, LOCKS.login, now),
      fail(env.DB, kIp, LOCKS.loginIp, now),
      fail(env.DB, kAll, LOCKS.loginAll, now),
    ]);
    await audit(env.DB, { actor: user ? { userId: user.id, byLine: "" } : null, action: "login.fail", target: loginId, ip });
    const wait = Math.max(a ?? 0, b ?? 0, trusted ? 0 : (c ?? 0));
    if (wait) throw tooMany(wait);
    throw new ApiError(401, WRONG);
  }
  const u = user!;
  if (!u.active) throw new ApiError(403, "This login is turned off. Ask the Super Admin to turn it on.");

  const tx = new Tx(env.DB).bump();
  if (res.rehash) tx.add(`UPDATE users SET pass_hash = ?1, ver = ${VER} WHERE id = ?2 AND pass_hash IS NULL`, res.rehash, u.id);
  tx.add(`UPDATE users SET last_login_at = ?1, ver = ${VER} WHERE id = ?2`, now, u.id);
  const s = await createSession(tx, u.role, { userId: u.id, name: u.name, expiresAt: now + ADMIN_SESSION_MS, ip }, now);
  tx.add("DELETE FROM auth_failures WHERE key = ?1", kLogin);
  const byLine = `${u.name} (${u.role === "super" ? "Super Admin" : u.role === "staff" ? "Staff" : "Accounts"})`;
  tx.audit({ userId: u.id, byLine }, "login", u.id, res.rehash ? { first: true } : undefined, ip);
  await tx.run();

  // kAll is not cleared here: its window runs out on its own, so a sign-in can't reset the cap.
  const headers = new Headers();
  headers.append("set-cookie", setCookie(ADMIN_COOKIE, s.token));
  headers.append("set-cookie", await deviceCookie(env, u.id, res.rehash ?? u.pass_hash!, now));
  return json(meOf({ sessionId: s.id, role: u.role, name: u.name, userId: u.id, login: u.login, byLine }), 200, headers);
}

/* ---------- device cookie ---------- */

/** How long a browser stays trusted for its login after a successful sign-in (renewed on every sign-in). */
const DEVICE_MS = 180 * 24 * 60 * 60 * 1000;

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/**
 * `<userId>.<expiresMs>.<base64url HMAC-SHA256(pepper, "device|<userId>|<expiresMs>|<pass_hash>")>`.
 * The password hash is signed too, so a new password ends the trust of every older cookie.
 */
async function deviceToken(env: Env, userId: string, passHash: string, expiresAt: number): Promise<string> {
  const sig = await hmacSha256(pepperOf(env), `device|${userId}|${expiresAt}|${passHash}`);
  return `${userId}.${expiresAt}.${b64url(sig)}`;
}

const deviceCookie = async (env: Env, userId: string, passHash: string, now: number) =>
  setDeviceCookie(await deviceToken(env, userId, passHash, now + DEVICE_MS), DEVICE_MS / 1000);

/** True for an unexpired device cookie signed for this user's current password (else: missing, forged, stale). */
async function trustedDevice(env: Env, req: Request, user: UserRow, now: number): Promise<boolean> {
  const raw = parseCookies(req)[DEVICE_COOKIE];
  const m = raw ? /^([A-Za-z0-9_-]{1,64})\.(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(raw) : null;
  if (!m || m[1] !== user.id) return false;
  const expiresAt = Number(m[2]);
  if (!(expiresAt > now)) return false;
  const want = await deviceToken(env, user.id, user.pass_hash ?? "", expiresAt);
  const enc = new TextEncoder();
  return sameBytes(enc.encode(want), enc.encode(raw!));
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
  const next = str(body.next, "New password", PASSWORD_MIN, 200, false);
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
  // A password change ends any open email link.
  tx.add("DELETE FROM password_tokens WHERE user_id = ?1", a.userId);
  tx.audit({ userId: a.userId, byLine: a.byLine }, "password.change", a.userId, { logoutOthers }, ip);
  await tx.run();
  // This browser stays trusted under the new password; every other device cookie stops counting.
  return json({ ok: true }, 200, { "set-cookie": await deviceCookie(env, a.userId, hash, now) });
}

export const authRoutes = {
  "POST /api/auth/login": login,
  "POST /api/auth/logout": logout,
  "GET /api/auth/me": me,
  "POST /api/auth/password": password,
};
