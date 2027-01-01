/**
 * Sessions. The cookie holds a random token; D1 stores only its SHA-256.
 * Admin sessions end 30 days after sign-in at the latest (or on logout, deactivation or Who's online).
 * Customer sessions end 2 hours after entry unless the Super Admin adds time.
 */
import { ADMIN_SESSION_MS } from "../lib/admin/model";
import type { Env } from "./cf";
import { randomToken, sha256Hex } from "./crypto";
import { ADMIN_COOKIE, CUSTOMER_COOKIE, parseCookies } from "./http";
import { Tx, VER } from "./tx";

export const CUSTOMER_SESSION_MS = 7_200_000;

export type AdminRole = "super" | "staff" | "accounts";
export type SessionKind = "customer" | AdminRole;
export type EndReason = "logout" | "expired" | "admin";

const ROLE_LABEL: Record<AdminRole, string> = { super: "Super Admin", staff: "Staff", accounts: "Accounts" };

export interface AdminCtx {
  sessionId: string;
  role: AdminRole;
  name: string;
  userId: string;
  login: string;
  /** "Priya (Accounts)", stored on records. */
  byLine: string;
}

export interface CustomerRow {
  id: string;
  name: string;
  customer_id: string | null;
  customer_type: string | null;
  started_at: number;
  expires_at: number | null;
  ended_at: number | null;
  end_reason: EndReason | null;
}

export interface NewSession {
  userId?: string | null;
  /** Customer sessions: customer_id and name are read from the customer with this mobile, in the same batch. */
  customerMobile?: string;
  customerType?: string | null;
  name: string;
  expiresAt?: number | null;
  ip?: string | null;
}

/** Adds the session insert to tx. Returns the cookie token; it is never stored. */
export async function createSession(tx: Tx, kind: SessionKind, f: NewSession, now = Date.now()) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const id = crypto.randomUUID();
  const expiresAt = f.expiresAt ?? null;
  if (f.customerMobile) {
    tx.add(
      `INSERT INTO sessions (id, token_hash, kind, user_id, customer_id, customer_type, name, typed_name, mobile, started_at, expires_at, ip, ver)
       SELECT ?1, ?2, ?3, NULL, c.id, ?4, c.name, ?9, c.mobile, ?5, ?6, ?7, ${VER} FROM customers c WHERE c.mobile = ?8`,
      id, tokenHash, kind, f.customerType ?? null, now, expiresAt, f.ip ?? null, f.customerMobile, f.name,
    );
  } else {
    tx.add(
      `INSERT INTO sessions (id, token_hash, kind, user_id, customer_id, customer_type, name, mobile, started_at, expires_at, ip, ver)
       VALUES (?1, ?2, ?3, ?4, NULL, NULL, ?5, NULL, ?6, ?7, ?8, ${VER})`,
      id, tokenHash, kind, f.userId ?? null, f.name, now, expiresAt, f.ip ?? null,
    );
  }
  return { id, token, startedAt: now, expiresAt };
}

async function tokenHashFrom(req: Request, cookie: string): Promise<string | null> {
  const token = parseCookies(req)[cookie];
  if (!token || token.length > 100) return null;
  return sha256Hex(token);
}

/**
 * The live admin session for this request, or null. One indexed lookup.
 * A session started more than 30 days ago is refused even without an end time.
 */
export async function getAdmin(env: Env, req: Request, now = Date.now()): Promise<AdminCtx | null> {
  const hash = await tokenHashFrom(req, ADMIN_COOKIE);
  if (!hash) return null;
  const row = await env.DB.prepare(
    `SELECT s.id, s.kind, u.name, u.id AS user_id, u.login FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?1 AND s.kind <> 'customer' AND s.ended_at IS NULL AND (s.expires_at IS NULL OR s.expires_at > ?2) AND s.started_at > ?3 AND u.active = 1`,
  )
    .bind(hash, now, now - ADMIN_SESSION_MS)
    .first<{ id: string; kind: AdminRole; name: string; user_id: string; login: string }>();
  if (!row) return null;
  return {
    sessionId: row.id,
    role: row.kind,
    name: row.name,
    userId: row.user_id,
    login: row.login,
    byLine: `${row.name} (${ROLE_LABEL[row.kind]})`,
  };
}

export const isLive = (s: { ended_at: number | null; expires_at: number | null }, now = Date.now()) =>
  s.ended_at === null && (s.expires_at === null || s.expires_at > now);

/**
 * The customer session row for this request's cookie (live or not), or null.
 * name = the name typed in this visit; the saved name stays on the customer record for the panel.
 */
export async function getCustomer(env: Env, req: Request): Promise<CustomerRow | null> {
  const hash = await tokenHashFrom(req, CUSTOMER_COOKIE);
  if (!hash) return null;
  return env.DB.prepare(
    `SELECT id, COALESCE(typed_name, name) AS name, customer_id, customer_type, started_at, expires_at, ended_at, end_reason FROM sessions
     WHERE token_hash = ?1 AND kind = 'customer'`,
  )
    .bind(hash)
    .first<CustomerRow>();
}

/** Why a customer session is no longer live: admin, expired or null (logged out / unknown). */
export function endedWhy(s: CustomerRow | null, now = Date.now()): "admin" | "expired" | null {
  if (!s) return null;
  if (s.end_reason === "admin") return "admin";
  if (s.end_reason === "expired" || (s.ended_at === null && s.expires_at !== null && s.expires_at <= now)) return "expired";
  return null;
}

/** Adds "end this session" to tx (only if it is still open). */
export function endSession(tx: Tx, sessionId: string, reason: EndReason, now = Date.now()): void {
  tx.add(`UPDATE sessions SET ended_at = ?1, end_reason = ?2, ver = ${VER} WHERE id = ?3 AND ended_at IS NULL`, now, reason, sessionId);
}
