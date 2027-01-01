/**
 * Password links in emails: `${SITE_URL}/vk-admin#set=<token>`.
 * The token sits in the URL fragment, which browsers never send to the server or in Referer; the
 * sign-in page removes it from the address bar at once. Only sha256(token) is stored. A person has
 * at most one working link: a new link deletes their older ones, and any password change deletes it.
 * Opening a link never uses it up (POST /api/auth/link only checks); setting the password does.
 * kind 'reset' = Forgot password (60 minutes), 'admin' = sent by the Super Admin (72 hours).
 */
import { LINK_MS, ROLE_LABEL } from "../lib/admin/model";
import type { Env } from "./cf";
import { randomToken, sha256Hex } from "./crypto";
import { siteUrl } from "./email";
import type { AdminRole } from "./session";
import type { Tx } from "./tx";

export type LinkKind = keyof typeof LINK_MS;

export interface LinkRow {
  id: string;
  kind: LinkKind;
  expires_at: number;
  user_id: string;
  name: string;
  login: string;
  role: AdminRole;
  /** 1 when the person has no password yet (an invite). */
  no_pw: number;
}

/**
 * Adds "delete this person's older links, then store a new one" to tx and returns the new token
 * (it is never stored). The row is only written while the login exists and is on.
 */
export async function newLink(tx: Tx, userId: string, kind: LinkKind, now: number): Promise<string> {
  const token = randomToken();
  tx.add("DELETE FROM password_tokens WHERE user_id = ?1", userId);
  tx.add(
    `INSERT INTO password_tokens (id, token_hash, user_id, kind, created_at, expires_at)
     SELECT ?1, ?2, id, ?4, ?5, ?6 FROM users WHERE id = ?3 AND active = 1`,
    crypto.randomUUID(), await sha256Hex(token), userId, kind, now, now + LINK_MS[kind],
  );
  return token;
}

/** The link to put in the email. Callers check emailReady() first. */
export function linkUrl(env: Env, token: string): string {
  const site = siteUrl(env);
  if (!site) throw new Error("SITE_URL is not set");
  return `${site}/vk-admin#set=${token}`;
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The unexpired link with this token, for a login that is on; else null. One indexed lookup. */
export async function findLink(env: Env, token: unknown, now: number): Promise<LinkRow | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  return env.DB.prepare(
    `SELECT t.id, t.kind, t.expires_at, u.id AS user_id, u.name, u.login, u.role, u.pass_hash IS NULL AS no_pw
     FROM password_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ?1 AND t.expires_at > ?2 AND u.active = 1`,
  )
    .bind(await sha256Hex(token), now)
    .first<LinkRow>();
}

/**
 * Adds "lift every sign-in lock on this login" to tx: the password-change key, the cross-IP cap and
 * the per-IP "login:<id>|<ip>" keys (a key range, not LIKE: a login may contain "_").
 */
export function clearLoginLocks(tx: Tx, login: string): void {
  tx.add(
    "DELETE FROM auth_failures WHERE key IN (?1, ?2) OR (key >= ?3 AND key < ?4)",
    `login:${login}`, `login-all:${login}`, `login:${login}|`, `login:${login}}`,
  );
}

/* ---------- email texts (plain text, short) ---------- */

export interface MailPerson {
  name: string;
  login: string;
  role: AdminRole;
}

export interface MailText {
  subject: string;
  text: string;
}

const IST = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const india = (t: number) => `${IST.format(t)} India time`;
/** One line: a name with line breaks can't add lines to the email. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const lines = (...parts: string[]) => parts.join("\n");

/** Forgot password (60 minutes). */
export function resetMail(p: MailPerson, url: string, expiresAt: number): MailText {
  return {
    subject: "VK Watches: set a new password",
    text: lines(
      `Hello ${oneLine(p.name)},`,
      "",
      `Someone asked to set a new password for your VK Watches login ${p.login}.`,
      "",
      "Open this link to choose a new password:",
      url,
      "",
      `The link works once. It stops working after 60 minutes, at ${india(expiresAt)}.`,
      "",
      "If you didn't ask for this, ignore this email. Your password stays as it is.",
      "",
      "VK Watches",
    ),
  };
}

/** Invite from the Super Admin (3 days): the person has no password yet. */
export function inviteMail(p: MailPerson, byName: string, url: string, expiresAt: number): MailText {
  const by = oneLine(byName);
  return {
    subject: "VK Watches: your new login",
    text: lines(
      `Hello ${oneLine(p.name)},`,
      "",
      `${by} made a VK Watches ${ROLE_LABEL[p.role]} login for you. Your login is ${p.login}.`,
      "",
      "Open this link to choose your password:",
      url,
      "",
      `The link works once, within 3 days (until ${india(expiresAt)}). If it runs out, ask ${by} to send a new one.`,
      "",
      "If you weren't expecting this, ignore this email.",
      "",
      "VK Watches",
    ),
  };
}

/** Reset link sent by the Super Admin (3 days) to someone who has a password. */
export function linkMail(p: MailPerson, byName: string, url: string, expiresAt: number): MailText {
  return {
    subject: "VK Watches: set a new password",
    text: lines(
      `Hello ${oneLine(p.name)},`,
      "",
      `${oneLine(byName)} sent you a link to set a new password for your VK Watches login ${p.login}.`,
      "",
      "Open this link to choose a new password:",
      url,
      "",
      `The link works once, within 3 days (until ${india(expiresAt)}). Your current password keeps working until you set a new one.`,
      "",
      "If you didn't expect this, ignore this email.",
      "",
      "VK Watches",
    ),
  };
}

/** Sent after a password was set with an email link, when the person had a password before. */
export function changedMail(p: MailPerson, at: number): MailText {
  return {
    subject: "VK Watches: your password was changed",
    text: lines(
      `Hello ${oneLine(p.name)},`,
      "",
      `The password of your VK Watches login ${p.login} was changed with an email link on ${india(at)}. Devices that were still signed in were logged out.`,
      "",
      "If this was you, you don't need to do anything.",
      "",
      p.role === "super"
        ? "If it wasn't you, use Forgot password on the sign-in page at once to set a new password."
        : "If it wasn't you, tell the Super Admin at once, so they can set a new password for you in Team logins.",
      "",
      "VK Watches",
    ),
  };
}
