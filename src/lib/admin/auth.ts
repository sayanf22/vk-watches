/**
 * Admin sign-in (Super Admin, Staff, Accounts), backed by the Worker API.
 *
 * - POST /api/auth/login checks the password on the server (PBKDF2 hash, rate limit,
 *   lockout after 5 wrong tries) and sets an httpOnly __Host-vk_a cookie.
 * - GET /api/auth/me tells this browser who is signed in (loaded once per page load).
 * - Signed in for up to 30 days: until logout, until the Super Admin logs the person out or
 *   turns the login off, or 30 days after sign-in, whichever comes first.
 */
import { useSyncExternalStore } from "react";
import type { Role } from "./model";

export type SignInResult = { ok: true; role: Role } | { ok: false; error: string };

export interface AdminSession {
  sessionId: string;
  role: Role;
  name: string;
  memberId?: string;
  /** Email or login ID used to sign in. */
  login: string;
}

/* ---------- store: undefined = not known yet, null = signed out ---------- */

let state: AdminSession | null | undefined = undefined;
let loading = false;
const listeners = new Set<() => void>();

function set(s: AdminSession | null) {
  state = s;
  for (const l of listeners) l();
}

function load() {
  if (loading || state !== undefined) return;
  loading = true;
  fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
    .then(async (r) => set(r.ok ? ((await r.json()) as AdminSession) : null))
    .catch(() => set(null))
    .finally(() => {
      loading = false;
    });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  load();
  return () => {
    listeners.delete(cb);
  };
}

async function post(path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const r = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "No connection. Check the internet and try again." } };
  }
}

const errorOf = (data: Record<string, unknown>, fallback: string) => (typeof data.error === "string" ? data.error : fallback);

export async function signIn(identifier: string, password: string): Promise<SignInResult> {
  const r = await post("/api/auth/login", { login: identifier.trim(), password });
  if (!r.ok) return { ok: false, error: errorOf(r.data, "Could not sign in. Please try again.") };
  const s = r.data as unknown as AdminSession;
  set(s);
  return { ok: true, role: s.role };
}

export async function signOut(): Promise<void> {
  await post("/api/auth/logout");
  set(null);
}

/** The server answered 401 (session ended elsewhere): show the sign-in page. */
export function markSignedOut(): void {
  if (state !== null) set(null);
}

/** Changes the signed-in person's own password. */
export async function changePassword(input: { current: string; next: string; logoutOthers: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await post("/api/auth/password", input);
  if (r.status === 401) set(null);
  return r.ok ? { ok: true } : { ok: false, error: errorOf(r.data, "Could not change the password. Please try again.") };
}

/* ---------- Forgot password and email links (no session needed) ---------- */

export interface LinkInfo {
  name: string;
  login: string;
  /** An invite: the person has no password yet. */
  firstTime: boolean;
  expiresAt: number;
}

type Failed = { ok: false; error: string; reason?: string };
const failed = (r: { data: Record<string, unknown> }, fallback: string): Failed => ({
  ok: false,
  error: errorOf(r.data, fallback),
  reason: typeof r.data.reason === "string" ? r.data.reason : undefined,
});

/** Asks for a link by email. The answer is the same whether or not the email has a login. */
export async function requestReset(email: string): Promise<{ ok: true } | Failed> {
  const r = await post("/api/auth/forgot", { email: email.trim() });
  return r.ok ? { ok: true } : failed(r, "Could not send the link. Please try again.");
}

/** Checks a link from an email without using it up. reason "invalid" = expired, used or wrong. */
export async function checkLink(token: string): Promise<{ ok: true; link: LinkInfo } | Failed> {
  const r = await post("/api/auth/link", { token });
  return r.ok ? { ok: true, link: r.data as unknown as LinkInfo } : failed(r, "Could not check the link. Please try again.");
}

/** Sets a new password with a link. It does not sign in. */
export async function setPasswordFromLink(token: string, password: string): Promise<{ ok: true; login: string } | Failed> {
  const r = await post("/api/auth/set-password", { token, password });
  return r.ok ? { ok: true, login: String(r.data.login ?? "") } : failed(r, "Could not save the password. Please try again.");
}

/** undefined while loading (and on the server), null when signed out. */
export function useAdminSession(): AdminSession | null | undefined {
  return useSyncExternalStore<AdminSession | null | undefined>(subscribe, () => state, () => undefined);
}

/** Who did something, for records ("Priya (Accounts)"). */
export function byLine(a: AdminSession): string {
  return `${a.name} (${a.role === "super" ? "Super Admin" : a.role === "staff" ? "Staff" : "Accounts"})`;
}
