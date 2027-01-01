/**
 * Email through Resend: text only (no HTML, so no tracking pixel), from VK Watches <no-reply@vkwatches.in>.
 * Email works only when RESEND_API_KEY is set and SITE_URL is a valid https address (links use SITE_URL,
 * never the request's Host). Every attempt writes one email_log row (kind, user, result; no address
 * or content) so the daily caps can be counted. Log lines never contain the address, the text or a link.
 */
import type { D1Database, Env } from "./cf";

export const MAIL_FROM = "VK Watches <no-reply@vkwatches.in>";
const RESEND_URL = "https://api.resend.com/emails";
const DAY_MS = 86_400_000;

/**
 * Resend Free allows 100 emails a day and 3,000 a month. At most 80 in any 24 hours
 * (80 x 31 = 2,480), and at most 40 of them from the public Forgot password. One login gets at
 * most 3 Forgot password emails in 24 hours, so requests for one known address can't use up the 40.
 */
export const MAIL_CAPS = { dayTotal: 80, dayPublic: 40, dayResetPerLogin: 3 } as const;

export type MailKind = "reset" | "invite" | "link" | "changed";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  kind: MailKind;
  userId: string | null;
}

/** SITE_URL as an origin without a trailing slash (https only), or null when it is missing or not valid. */
export function siteUrl(env: Env): string | null {
  const raw = env.SITE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.origin;
  } catch {
    return null;
  }
}

export const emailReady = (env: Env): boolean => !!env.RESEND_API_KEY && siteUrl(env) !== null;

/** Resend, or (local tests only) a capture server on 127.0.0.1 / localhost with an explicit port. */
function endpoint(env: Env): string {
  const raw = env.RESEND_API_URL?.trim();
  if (!raw) return RESEND_URL;
  try {
    const u = new URL(raw);
    if (u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost") && u.port && !u.username && !u.password) {
      return u.toString();
    }
  } catch {
    // Not a URL: ignored.
  }
  return RESEND_URL;
}

/** Emails tried in the last 24 hours: all of them, and the ones from the public Forgot password. */
export async function mailsToday(db: D1Database, now: number): Promise<{ total: number; pub: number }> {
  const row = await db
    .prepare("SELECT COUNT(*) AS total, COALESCE(SUM(kind = 'reset'), 0) AS pub FROM email_log WHERE at > ?1")
    .bind(now - DAY_MS)
    .first<{ total: number; pub: number }>();
  return { total: row?.total ?? 0, pub: row?.pub ?? 0 };
}

/** Forgot password emails tried in the last 24 hours for the login with this email (0 if there is none). */
export async function resetsToday(db: D1Database, login: string, now: number): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM email_log
       WHERE at > ?1 AND kind = 'reset' AND user_id = (SELECT id FROM users WHERE login = ?2)`,
    )
    .bind(now - DAY_MS, login)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * Sends one email and logs the attempt. Never throws (safe in ctx.waitUntil).
 * Returns true when Resend accepted it.
 */
export async function sendMail(env: Env, m: Mail, now = Date.now()): Promise<boolean> {
  let ok = false;
  let status: number | null = null;
  if (env.RESEND_API_KEY) {
    try {
      const res = await fetch(endpoint(env), {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.RESEND_API_KEY}`,
          "content-type": "application/json",
          "user-agent": "vk-watches",
        },
        body: JSON.stringify({ from: MAIL_FROM, to: [m.to], subject: m.subject, text: m.text }),
        signal: AbortSignal.timeout(10_000),
      });
      status = res.status;
      ok = res.ok;
      await res.body?.cancel();
    } catch {
      // Timeout or network error: status stays null.
    }
  }
  if (!ok) console.error("Email send failed", m.kind, status);
  try {
    await env.DB.prepare("INSERT INTO email_log (at, kind, user_id, ok, status) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(now, m.kind, m.userId, ok ? 1 : 0, status)
      .run();
  } catch {
    console.error("Email log failed", m.kind);
  }
  return ok;
}
