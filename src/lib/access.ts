/**
 * Customer access: code -> name & mobile -> catalogue. No approval step.
 *
 * FRONTEND PHASE: runs on the demo database (src/lib/admin/db.ts). A visit is
 * saved as a customer profile (reused when the mobile number already exists) and
 * shows in Customers and Who's online in the admin panel.
 * BACKEND PHASE: each function becomes a Worker API call:
 *  - codes are checked on the server (rate limited), never shipped to the browser
 *  - the session is an httpOnly cookie that expires after 2 hours
 */
import { CUSTOMER_SESSION_MS, endSession, isLive, readDB, subscribeDB, uid, writeDB, type Session } from "./admin/db";
import { isValidMobile as validMobile, upsertAccessCustomer } from "./admin/customers";
import type { CustomerSession, CustomerType } from "./types";

export const SESSION_HOURS = 2;

const SESSION_KEY = "vk.access.session";
const FAIL_KEY = "vk.access.fails";
const NOTICE_KEY = "vk.notice";
const SESSION_EVENT = "vk:session";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
}

function typeForCode(code: string): CustomerType | null {
  const codes = readDB().codes;
  const hit = (Object.keys(codes) as CustomerType[]).find((t) => codes[t] === normaliseCode(code));
  return hit ?? null;
}

export type CodeCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" | "locked"; retryInSeconds?: number };

export async function checkAccessCode(code: string): Promise<CodeCheck> {
  await wait(350);
  const fails = JSON.parse(sessionStorage.getItem(FAIL_KEY) ?? '{"n":0,"until":0}') as { n: number; until: number };
  if (fails.until > Date.now()) {
    return { ok: false, reason: "locked", retryInSeconds: Math.ceil((fails.until - Date.now()) / 1000) };
  }
  if (typeForCode(code)) {
    sessionStorage.removeItem(FAIL_KEY);
    return { ok: true };
  }
  const n = fails.n + 1;
  const until = n >= 5 ? Date.now() + 60_000 : 0;
  sessionStorage.setItem(FAIL_KEY, JSON.stringify({ n: until ? 0 : n, until }));
  return until ? { ok: false, reason: "locked", retryInSeconds: 60 } : { ok: false, reason: "invalid" };
}

export const isValidMobile = validMobile;

/** Valid code + name + mobile = in. Creates (or reuses) the customer profile and starts a 2-hour session. */
export async function enterCatalogue(input: { code: string; name: string; mobile: string }): Promise<{ ok: true; name: string; expiresAt: number } | { ok: false; error: string }> {
  await wait(300);
  const type = typeForCode(input.code);
  if (!type) return { ok: false, error: "That code isn't valid any more. Enter it again." };
  if (!validMobile(input.mobile)) return { ok: false, error: "Enter a valid 10-digit mobile number." };
  if (input.name.trim().length < 2) return { ok: false, error: "Enter your full name." };
  const now = Date.now();
  const session: Session = { id: uid(), kind: "customer", name: input.name.trim(), mobile: input.mobile, customerType: type, startedAt: now, expiresAt: now + CUSTOMER_SESSION_MS };
  writeDB((d) => {
    const c = upsertAccessCustomer(d, { name: input.name, mobile: input.mobile, type }, now);
    session.customerId = c.id;
    session.name = c.name;
    // One live session per customer: a new entry replaces the old one.
    for (const s of d.sessions) if (s.kind === "customer" && s.customerId === c.id && !s.endedAt) {
      s.endedAt = now;
      s.endReason = "logout";
    }
    d.sessions.unshift(session);
  });
  sessionStorage.setItem(SESSION_KEY, session.id);
  window.dispatchEvent(new Event(SESSION_EVENT));
  return { ok: true, name: session.name, expiresAt: session.expiresAt! };
}

export function customerSessionId(): string | null {
  return sessionStorage.getItem(SESSION_KEY);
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

function currentSession() {
  const id = sessionStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return readDB().sessions.find((s) => s.id === id && s.kind === "customer") ?? null;
}

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === "undefined") return null;
  const s = currentSession();
  if (!s || !isLive(s)) return null;
  return { name: s.name, startedAt: s.startedAt, expiresAt: s.expiresAt ?? 0 };
}

/** Why the last session ended, so the access page can explain it. */
export function customerEndReason(): "admin" | "expired" | null {
  const s = currentSession();
  if (!s) return null;
  if (s.endReason === "admin") return "admin";
  if (s.endReason === "expired" || (s.expiresAt !== null && s.expiresAt <= Date.now())) return "expired";
  return null;
}

export function endCustomerSession(): void {
  const s = currentSession();
  if (s && isLive(s)) endSession(s.id, "logout");
  sessionStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

/** Which price view the current session sees. Backend: decided on the server. */
export function mockPriceView(): CustomerType {
  return currentSession()?.customerType ?? "regular";
}

/* useSyncExternalStore helpers. Also re-check when the demo database changes (admin logs someone out). */
export function subscribeSession(cb: () => void): () => void {
  window.addEventListener(SESSION_EVENT, cb);
  const offDB = subscribeDB(cb);
  return () => {
    window.removeEventListener(SESSION_EVENT, cb);
    offDB();
  };
}
export function sessionSnapshot(): string | null {
  const s = getCustomerSession();
  return s ? JSON.stringify(s) : null;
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
