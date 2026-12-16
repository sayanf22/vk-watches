/**
 * Customer access flow: code -> name & mobile -> Super Admin approval -> catalogue.
 *
 * FRONTEND PHASE: runs on the demo database (src/lib/admin/db.ts), so a request
 * sent here shows up in the Super Admin's Approvals screen in another tab.
 * BACKEND PHASE: each function becomes a Worker API call:
 *  - codes are checked on the server (rate limited), never shipped to the browser
 *  - approval is pushed live from a Durable Object
 *  - the session is an httpOnly cookie that expires after 2 hours
 */
import { endSession, housekeep, isLive, readDB, REQUEST_WAIT_MS, subscribeDB, uid, writeDB } from "./admin/db";
import type { AccessRequest, AccessRequestStatus, CustomerSession, CustomerType } from "./types";

export const SESSION_HOURS = 2;
export const REQUEST_WAIT_MINUTES = REQUEST_WAIT_MS / 60_000;

const REQ_KEY = "vk.access.request";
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
  await wait(400);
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

export function isValidMobile(mobile: string): boolean {
  return /^[6-9]\d{9}$/.test(mobile);
}

export async function sendAccessRequest(input: { code: string; name: string; mobile: string }): Promise<AccessRequest> {
  await wait(500);
  const type = typeForCode(input.code) ?? "regular";
  const req: AccessRequest = {
    id: uid(),
    name: input.name.trim(),
    mobile: input.mobile,
    createdAt: Date.now(),
    status: "pending",
  };
  writeDB((d) => {
    // One waiting request per mobile number.
    for (const r of d.requests) {
      if (r.kind === "customer" && r.mobile === req.mobile && r.status === "pending") r.status = "cancelled";
    }
    d.requests.unshift({ ...req, kind: "customer", customerType: type });
  });
  sessionStorage.setItem(REQ_KEY, req.id);
  return req;
}

export async function getRequestStatus(id: string): Promise<AccessRequestStatus> {
  housekeep();
  const r = readDB().requests.find((x) => x.id === id);
  if (!r) return "cancelled";
  if (r.status === "approved" && r.sessionId) {
    sessionStorage.setItem(SESSION_KEY, r.sessionId);
    sessionStorage.removeItem(REQ_KEY);
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
  return r.status;
}

export async function cancelAccessRequest(): Promise<void> {
  const id = sessionStorage.getItem(REQ_KEY);
  sessionStorage.removeItem(REQ_KEY);
  if (!id) return;
  writeDB((d) => {
    const r = d.requests.find((x) => x.id === id);
    if (!r || r.status !== "pending") return false;
    r.status = "cancelled";
    r.decidedAt = Date.now();
  });
}

export function customerSessionId(): string | null {
  return sessionStorage.getItem(SESSION_KEY);
}

/* Where to go after approval (a product link opened before signing in). */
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
  return { name: s.name, approvedAt: s.startedAt, expiresAt: s.expiresAt ?? 0 };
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
