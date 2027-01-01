/**
 * Password links, no session needed:
 *   POST /api/auth/forgot        emails a link to an admin login with this email (same answer either way)
 *   POST /api/auth/link          is this link still good? (never uses it up, so mail scanners can't burn it)
 *   POST /api/auth/set-password  sets a new password with a link (single use)
 * Links: see links.ts. Limits: forgot:<email>, forgot-ip:<ip>, link-ip:<ip> (limits.ts) plus the
 * LOGIN_LIMIT binding, and the daily email caps (email.ts), including 3 Forgot password emails per
 * login in 24 hours.
 */
import { ROLE_LABEL, isEmailLogin, LINK_MS, PASSWORD_MIN } from "../../lib/admin/model";
import type { Ctx, Env } from "../cf";
import { hashPassword } from "../crypto";
import { emailReady, MAIL_CAPS, mailsToday, resetsToday, sendMail } from "../email";
import { ApiError, clientIp, clientKey, json, readJson } from "../http";
import { check, COUNT_SQL, countParams, fail, LOCKS, rate } from "../limits";
import { changedMail, clearLoginLocks, findLink, linkUrl, newLink, resetMail } from "../links";
import type { AdminRole } from "../session";
import { Tx, VER } from "../tx";
import { str } from "../validate";
import { pepperOf, tooMany } from "./auth";

const NOT_EMAIL =
  "You sign in with a login ID, so we can't email you. Ask the Super Admin to set a new password for you in Team logins.";
const NO_EMAIL = "Email is not set up yet. Ask the Super Admin to set a new password for you.";
const BAD_LINK = "This link has expired or was already used. Ask for a new one.";
const badLinkError = () => new ApiError(400, BAD_LINK, { reason: "invalid" });

async function forgot(req: Request, env: Env, ctx: Ctx): Promise<Response> {
  const body = await readJson(req, 2048);
  const email = str(body.email, "Email", 1, 100).toLowerCase();
  // Decided from the format alone, so it tells nothing about which logins exist.
  if (!isEmailLogin(email)) throw new ApiError(400, NOT_EMAIL, { reason: "not-email" });
  const ip = clientIp(req);
  const k = clientKey(req);
  const now = Date.now();
  const kEmail = `forgot:${email}`;
  const kIp = `forgot-ip:${k}`;

  if (!(await rate(env.LOGIN_LIMIT, `forgot:${k}`))) throw tooMany(60);
  const locked = await check(env.DB, [kIp, kEmail], now);
  if (locked) throw tooMany(locked);
  if (!emailReady(env)) throw new ApiError(503, NO_EMAIL);

  const [user, sent, mine] = await Promise.all([
    env.DB.prepare("SELECT id, name, login, role, active FROM users WHERE login = ?1")
      .bind(email)
      .first<{ id: string; name: string; login: string; role: AdminRole; active: number }>(),
    mailsToday(env.DB, now),
    resetsToday(env.DB, email, now),
  ]);
  const mail =
    !!user &&
    user.active === 1 &&
    sent.total < MAIL_CAPS.dayTotal &&
    sent.pub < MAIL_CAPS.dayPublic &&
    mine < MAIL_CAPS.dayResetPerLogin;

  // Same batch for every email (two counters and one audit row); the link rows only for a login that
  // is on, while today's emails are under the caps (all, public, and 3 for this login). The answer
  // never says which case it was.
  const tx = new Tx(env.DB);
  tx.add(COUNT_SQL, ...countParams(kIp, LOCKS.forgotIp, now));
  tx.add(COUNT_SQL, ...countParams(kEmail, LOCKS.forgot, now));
  const token = mail && user ? await newLink(tx, user.id, "reset", now) : null;
  tx.audit(user ? { userId: user.id, byLine: "" } : null, "password.forgot", email, { emailed: mail }, ip);
  await tx.run();

  if (token && user) {
    const text = resetMail(user, linkUrl(env, token), now + LINK_MS.reset);
    ctx.waitUntil(sendMail(env, { to: user.login, kind: "reset", userId: user.id, ...text }, now));
  }
  return json({ ok: true });
}

/** Rate limit and lock check for link and set-password. Returns the client key. */
async function guardLink(req: Request, env: Env, now: number): Promise<string> {
  const k = clientKey(req);
  if (!(await rate(env.LOGIN_LIMIT, `link:${k}`))) throw tooMany(60);
  const locked = await check(env.DB, [`link-ip:${k}`], now);
  if (locked) throw tooMany(locked);
  return k;
}

/** Counts a wrong, expired or used link for this IP, then answers 400 (or 429 once locked). */
async function badLink(env: Env, k: string, now: number): Promise<never> {
  const wait = await fail(env.DB, `link-ip:${k}`, LOCKS.link, now);
  if (wait) throw tooMany(wait);
  throw badLinkError();
}

async function link(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req, 2048);
  const now = Date.now();
  const k = await guardLink(req, env, now);
  const row = await findLink(env, body.token, now);
  if (!row) return badLink(env, k, now);
  return json({ name: row.name, login: row.login, firstTime: !!row.no_pw && row.role !== "super", expiresAt: row.expires_at });
}

async function setPassword(req: Request, env: Env, ctx: Ctx): Promise<Response> {
  const body = await readJson(req, 4096);
  const now = Date.now();
  const k = await guardLink(req, env, now);
  const row = await findLink(env, body.token, now);
  if (!row) return badLink(env, k, now);
  const password = str(body.password, "New password", PASSWORD_MIN, 200, false);
  const hash = await hashPassword(password, pepperOf(env));
  const ip = clientIp(req);
  const byLine = `${row.name} (${ROLE_LABEL[row.role]})`;
  // The new hash has a random salt, so "pass_hash = <new hash>" marks that this batch's UPDATE applied.
  const applied = "EXISTS (SELECT 1 FROM users WHERE id = ?2 AND pass_hash = ?3)";

  const tx = new Tx(env.DB).bump();
  const upd = tx.add(
    `UPDATE users SET pass_hash = ?1,
       invite_used_at = CASE WHEN invited_at IS NOT NULL AND invite_used_at IS NULL THEN ?2 ELSE invite_used_at END,
       ver = ${VER}
     WHERE id = ?3 AND active = 1 AND EXISTS (SELECT 1 FROM password_tokens WHERE id = ?4 AND user_id = ?3 AND expires_at > ?2)`,
    hash, now, row.user_id, row.id,
  );
  // Single use: every link of this person goes; so do their admin sessions (device-cookie trust ends
  // by itself, it signs the password hash).
  tx.add(
    "DELETE FROM password_tokens WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM users WHERE id = ?1 AND pass_hash = ?2)",
    row.user_id, hash,
  );
  tx.add(
    `UPDATE sessions SET ended_at = ?1, end_reason = 'logout', ver = ${VER}
     WHERE user_id = ?2 AND kind <> 'customer' AND ended_at IS NULL AND ${applied}`,
    now, row.user_id, hash,
  );
  clearLoginLocks(tx, row.login);
  tx.add(
    `INSERT INTO audit_log (at, user_id, by_line, action, target, detail, ip)
     SELECT ?1, ?2, ?4, 'password.link', ?2, ?5, ?6 WHERE ${applied}`,
    now, row.user_id, hash, byLine, JSON.stringify({ kind: row.kind }), ip,
  );
  const res = await tx.run();
  if (!res[upd]?.meta.changes) throw badLinkError();

  if (!row.no_pw && isEmailLogin(row.login)) {
    const person = { name: row.name, login: row.login, role: row.role };
    ctx.waitUntil(
      (async () => {
        const sent = await mailsToday(env.DB, now);
        if (sent.total >= MAIL_CAPS.dayTotal) return;
        await sendMail(env, { to: row.login, kind: "changed", userId: row.user_id, ...changedMail(person, now) }, now);
      })().catch(() => console.error("Email send failed", "changed", null)),
    );
  }
  return json({ ok: true, login: row.login });
}

export const passwordRoutes = {
  "POST /api/auth/forgot": forgot,
  "POST /api/auth/link": link,
  "POST /api/auth/set-password": setPassword,
};
