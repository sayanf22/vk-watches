/**
 * Customer access: code -> name & mobile -> catalogue. No approval step.
 *
 * Backed by the Worker API:
 *  - codes are checked on the server (rate limited, locked after 5 wrong tries) and never reach the browser
 *  - entering saves the visit as a customer profile (one per mobile number)
 *  - the session is an httpOnly __Host-vk_c cookie that ends after 2 hours
 * This browser only keeps a copy of "who is in" (GET /api/access/session).
 */
import { isValidMobile as validMobile } from "./admin/customers";
import type { CustomerSession } from "./types";

export const SESSION_HOURS = 2;

const NOTICE_KEY = "vk.notice";
const SESSION_EVENT = "vk:session";

export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
}

/* ---------- session store ---------- */

type Live = CustomerSession & { sessionId: string };
interface State {
  session: Live | null;
  ended: "admin" | "expired" | null;
}

let state: State | undefined = undefined;
let snap: string | null | undefined = undefined;
let loading = false;
let loaded = false;

function set(s: State) {
  state = s;
  snap = s.session ? JSON.stringify({ name: s.session.name, startedAt: s.session.startedAt, expiresAt: s.session.expiresAt }) : null;
  window.dispatchEvent(new Event(SESSION_EVENT));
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

/** Reads the session from the server again (on page load, and when the catalogue asks). */
export async function refreshCustomerSession(): Promise<void> {
  if (loading) return;
  loading = true;
  try {
    const r = await fetch("/api/access/session", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    const data = (await r.json()) as State;
    set({ session: data.session, ended: data.ended ?? null });
  } catch {
    if (state === undefined) set({ session: null, ended: null });
  } finally {
    loading = false;
  }
}

export type CodeCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" | "locked"; retryInSeconds?: number };

export async function checkAccessCode(code: string): Promise<CodeCheck> {
  const r = await post("/api/access/check", { code: normaliseCode(code) });
  if (r.data.ok === true) return { ok: true };
  if (r.data.reason === "locked") return { ok: false, reason: "locked", retryInSeconds: Number(r.data.retryInSeconds) || 60 };
  return { ok: false, reason: "invalid" };
}

export const isValidMobile = validMobile;

/** Valid code + name + mobile = in. Creates (or reuses) the customer profile and starts a 2-hour session. */
export async function enterCatalogue(input: { code: string; name: string; mobile: string }): Promise<{ ok: true; name: string; expiresAt: number } | { ok: false; error: string }> {
  const r = await post("/api/access/enter", { code: normaliseCode(input.code), name: input.name.trim(), mobile: input.mobile });
  if (!r.ok) {
    if (r.data.reason === "locked") return { ok: false, error: `Too many tries. Please wait ${Number(r.data.retryInSeconds) || 60} seconds and enter the code again.` };
    return { ok: false, error: typeof r.data.error === "string" ? r.data.error : "Could not open the catalogue. Please try again." };
  }
  const s = r.data as unknown as Live;
  set({ session: s, ended: null });
  return { ok: true, name: s.name, expiresAt: s.expiresAt };
}

/** The server's id for this visit (used to keep "My list" per visit). */
export function customerSessionId(): string | null {
  return state?.session?.sessionId ?? null;
}

/* Name and mobile last entered on this device, so next time only the code is typed. */
const ME_KEY = "vk.gate.me";
export function rememberDetails(name: string, mobile: string): void {
  try {
    localStorage.setItem(ME_KEY, JSON.stringify({ name: name.trim().slice(0, 60), mobile: mobile.replace(/\D/g, "").slice(0, 10) }));
  } catch {
    // Private mode or storage full: they type it again next time.
  }
}
export function rememberedDetails(): { name: string; mobile: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(ME_KEY) ?? "null") as { name?: unknown; mobile?: unknown } | null;
    if (!v || typeof v.name !== "string" || typeof v.mobile !== "string") return null;
    return { name: v.name.slice(0, 60), mobile: v.mobile.replace(/\D/g, "").slice(0, 10) };
  } catch {
    return null;
  }
}

/* Where to go after entering (a product link opened before signing in). */
const NEXT_KEY = "vk.next";
export function rememberNext(path: string): void {
  if (path.startsWith("/catalogue")) sessionStorage.setItem(NEXT_KEY, path);
}
export function takeNext(): string {
  const n = sessionStorage.getItem(NEXT_KEY);
  sessionStorage.removeItem(NEXT_KEY);
  return n && n.startsWith("/catalogue") ? n : "/catalogue";
}

export function getCustomerSession(): CustomerSession | null {
  const s = state?.session;
  if (!s) return null;
  return { name: s.name, startedAt: s.startedAt, expiresAt: s.expiresAt };
}

/** Why the last session ended, so the access page can explain it. */
export function customerEndReason(): "admin" | "expired" | null {
  return state?.ended ?? null;
}

export function endCustomerSession(): void {
  set({ session: null, ended: null });
  void post("/api/access/logout");
}

/* useSyncExternalStore helpers. The first subscriber loads the session from the server. */
export function subscribeSession(cb: () => void): () => void {
  window.addEventListener(SESSION_EVENT, cb);
  if (!loaded) {
    loaded = true;
    void refreshCustomerSession();
  }
  return () => window.removeEventListener(SESSION_EVENT, cb);
}
/** undefined while loading, null when there is no session. */
export function sessionSnapshot(): string | null | undefined {
  return snap;
}
/** undefined on the server (not known yet), null when there is no session. */
export function serverSessionSnapshot(): string | null | undefined {
  return undefined;
}

/* One-time notice shown on the access page. */
export type GateNotice = "expired" | "signed-out" | "removed";
export function setGateNotice(n: GateNotice): void {
  sessionStorage.setItem(NOTICE_KEY, n);
}
export function readGateNotice(): GateNotice | null {
  return sessionStorage.getItem(NOTICE_KEY) as GateNotice | null;
}
export function clearGateNotice(): void {
  sessionStorage.removeItem(NOTICE_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}
