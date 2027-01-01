/**
 * Super Admin: Staff and Accounts logins. Passwords are hashed here and never sent back.
 * A login with an email address can be invited instead of given a password: it gets no password
 * (pass_hash NULL) and an email link to choose one (links.ts, 72 hours). team.sendLink sends that
 * invite again, or a reset link to someone who has a password. Emails count towards the daily caps
 * (email.ts) and at most 5 an hour go to one login.
 */
import { isEmailLogin, LINK_MS, PASSWORD_MIN } from "../../lib/admin/model";
import { hashPassword } from "../crypto";
import { emailReady, MAIL_CAPS, mailsToday, sendMail } from "../email";
import { ApiError } from "../http";
import { check, COUNT_SQL, countParams, LOCKS } from "../limits";
import { clearLoginLocks, inviteMail, linkMail, linkUrl, newLink } from "../links";
import { pepperOf } from "../routes/auth";
import type { AdminRole } from "../session";
import { Tx, VER } from "../tx";
import { bool, id, login, oneOf, str } from "../validate";
import { actorOf, SUPER, type Action, type ActionCtx } from "./types";

const ROLES = ["staff", "accounts"] as const;

/** Adds "end every open session of this login" to tx. */
function endUserSessions(tx: Tx, c: ActionCtx, userId: string): void {
  tx.add(`UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER} WHERE user_id = ?2 AND ended_at IS NULL`, c.now, userId);
}

/** Adds "this login's email links stop working" to tx. */
function endLinks(tx: Tx, userId: string): void {
  tx.add("DELETE FROM password_tokens WHERE user_id = ?1", userId);
}

async function member(c: ActionCtx, memberId: string) {
  const row = await c.env.DB.prepare(
    "SELECT id, role, name, login, active, pass_hash IS NULL AS no_pw FROM users WHERE id = ?1 AND role <> 'super'",
  )
    .bind(memberId)
    .first<{ id: string; role: AdminRole; name: string; login: string; active: number; no_pw: number }>();
  if (!row) throw new ApiError(404, "This login was deleted.");
  return row;
}

async function loginFree(c: ActionCtx, loginId: string, exceptId: string | null): Promise<void> {
  const row = await c.env.DB.prepare("SELECT id FROM users WHERE login = ?1").bind(loginId).first<{ id: string }>();
  if (row && row.id !== exceptId) throw new ApiError(409, "This login ID is taken.");
}

const password = (v: unknown) => str(v, "Password", PASSWORD_MIN, 200, false);

/** Email works and today's emails are under the total cap; else a plain error. */
async function canEmail(c: ActionCtx, noEmail: string, capped: string): Promise<void> {
  if (!emailReady(c.env)) throw new ApiError(503, noEmail);
  if ((await mailsToday(c.env.DB, c.now)).total >= MAIL_CAPS.dayTotal) throw new ApiError(429, capped);
}

const create: Action = {
  roles: SUPER,
  async run(c, input) {
    const name = str(input.name, "Name", 2, 40);
    const loginId = login(input.login, "Email or login ID");
    const role = oneOf(input.role, "Role", ROLES);
    const invite = input.invite === undefined ? false : bool(input.invite, "Send an invite");
    if (invite && !isEmailLogin(loginId)) throw new ApiError(400, "Use an email address to send an invite.");
    const pw = invite ? null : password(input.password);
    await loginFree(c, loginId, null);
    if (invite) {
      await canEmail(
        c,
        "Email is not set up yet. Type a password instead.",
        "Today's email limit is reached. Try again tomorrow, or type a password instead.",
      );
    }
    const hash = pw === null ? null : await hashPassword(pw, pepperOf(c.env));
    const newId = crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    tx.add(
      `INSERT INTO users (id, role, name, login, pass_hash, active, created_at, invited_at, ver) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ${VER})`,
      newId, role, name, loginId, hash, c.now, invite ? c.now : null,
    );
    // The link row is written after the user row in the same batch (newLink selects the user).
    const token = invite ? await newLink(tx, newId, "admin", c.now) : null;
    tx.audit(actorOf(c), "team.create", newId, invite ? { name, login: loginId, role, invite: true } : { name, login: loginId, role }, c.ip);
    await tx.run();
    if (token === null) return { ok: true, id: newId };
    const text = inviteMail({ name, login: loginId, role }, c.admin.name, linkUrl(c.env, token), c.now + LINK_MS.admin);
    const emailed = await sendMail(c.env, { to: loginId, kind: "invite", userId: newId, ...text }, c.now);
    return { ok: true, id: newId, emailed };
  },
};

/**
 * Emails a member a link: the invite again when they have no password yet, else a link to set a
 * new one. Either way their older link stops working.
 */
const sendLink: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const m = await member(c, memberId);
    if (!m.active) throw new ApiError(409, "This login is turned off. Turn it on first.");
    if (!isEmailLogin(m.login)) throw new ApiError(400, "This login has no email address. Use New password instead.");
    await canEmail(
      c,
      "Email is not set up yet. Use New password instead.",
      "Today's email limit is reached. Try again tomorrow, or use New password instead.",
    );
    const key = `mail-user:${memberId}`;
    const locked = await check(c.env.DB, [key], c.now);
    if (locked) throw new ApiError(429, `Too many emails to this login. Wait ${Math.ceil(locked / 60)} minutes.`, { retryInSeconds: locked });

    const invite = !!m.no_pw;
    const tx = new Tx(c.env.DB);
    tx.add(COUNT_SQL, ...countParams(key, LOCKS.mailUser, c.now));
    const token = await newLink(tx, memberId, "admin", c.now);
    if (invite) tx.bump().add(`UPDATE users SET invited_at = ?1, ver = ${VER} WHERE id = ?2`, c.now, memberId);
    tx.audit(actorOf(c), "team.sendLink", memberId, { kind: invite ? "invite" : "reset" }, c.ip);
    await tx.run();

    const url = linkUrl(c.env, token);
    const until = c.now + LINK_MS.admin;
    const text = invite ? inviteMail(m, c.admin.name, url, until) : linkMail(m, c.admin.name, url, until);
    const emailed = await sendMail(c.env, { to: m.login, kind: invite ? "invite" : "link", userId: memberId, ...text }, c.now);
    return { ok: true, kind: invite ? "invite" : "reset", emailed };
  },
};

const update: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const name = str(input.name, "Name", 2, 40);
    const loginId = login(input.login, "Email or login ID");
    const role = oneOf(input.role, "Role", ROLES);
    const active = bool(input.active, "Login is on");
    const old = await member(c, memberId);
    await loginFree(c, loginId, memberId);
    const tx = new Tx(c.env.DB).bump();
    tx.add(`UPDATE users SET name = ?1, login = ?2, role = ?3, active = ?4, ver = ${VER} WHERE id = ?5`, name, loginId, role, active ? 1 : 0, memberId);
    // Turned off, or a different role: open sessions end so the new rights apply at once.
    if (!active || role !== old.role) endUserSessions(tx, c, memberId);
    // Turned off, or a different login: a link already sent stops working (also after turning it on again).
    if (!active || loginId !== old.login) endLinks(tx, memberId);
    tx.audit(actorOf(c), "team.update", memberId, { name, login: loginId, role, active }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const setPassword: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const pw = password(input.password);
    const logout = input.logout === undefined ? false : bool(input.logout, "Log them out");
    const m = await member(c, memberId);
    const hash = await hashPassword(pw, pepperOf(c.env));
    const tx = new Tx(c.env.DB).bump();
    // A typed password replaces an invite that was not used yet.
    tx.add(
      `UPDATE users SET pass_hash = ?1, invited_at = CASE WHEN invite_used_at IS NULL THEN NULL ELSE invited_at END, ver = ${VER} WHERE id = ?2`,
      hash, memberId,
    );
    if (logout) endUserSessions(tx, c, memberId);
    clearLoginLocks(tx, m.login);
    // A password change ends any open email link.
    endLinks(tx, memberId);
    tx.audit(actorOf(c), "team.password", memberId, { logout }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const remove: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const old = await member(c, memberId);
    const tx = new Tx(c.env.DB).bump();
    endUserSessions(tx, c, memberId);
    // The foreign key also cascades; deleting first keeps it explicit.
    endLinks(tx, memberId);
    tx.add("DELETE FROM users WHERE id = ?1 AND role <> 'super'", memberId);
    tx.tomb("users", memberId);
    tx.audit(actorOf(c), "team.delete", memberId, { name: old.name, login: old.login }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

export const teamActions: Record<string, Action> = {
  "team.create": create,
  "team.update": update,
  "team.password": setPassword,
  "team.sendLink": sendLink,
  "team.delete": remove,
};
