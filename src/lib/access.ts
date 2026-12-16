/**
 * Customer access flow: code -> name & mobile -> admin approval -> catalogue.
 *
 * FRONTEND PHASE: this is a mock that runs in the browser so the screens can be
 * reviewed. The backend phase replaces each function with a call to the Worker API:
 *  - codes are checked on the server (rate limited), never shipped to the browser
 *  - approval is pushed live from a Durable Object
 *  - the session is an httpOnly cookie that expires after 2 hours
 * Keep the function signatures so the screens don't change.
 */
import type { AccessRequest, AccessRequestStatus, CustomerSession, CustomerType } from "./types";

export const SESSION_HOURS = 2;
/** How long a request waits for approval before it cancels (client: 1-2 minutes). */
export const REQUEST_WAIT_MINUTES = 2;

/** Mock codes and the price view each opens. Backend: stored in D1, editable by the Super Admin. */
const MOCK_CODES: Record<string, CustomerType> = {
  "VKW-WS26": "wholesale",
  "VKW-RS26": "reseller",
  "VKW-NU26": "regular",
};
const MOCK_APPROVE_AFTER_MS = 6000;

const REQ_KEY = "vk.access.request";
const SESSION_KEY = "vk.access.session";
const FAIL_KEY = "vk.access.fails";
/** Mock only. The real price view stays on the server, tied to the session cookie. */
const VIEW_KEY = "vk.mock.view";
const CODE_KEY = "vk.mock.code";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
}

export type CodeCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" | "locked"; retryInSeconds?: number };

export async function checkAccessCode(code: string): Promise<CodeCheck> {
  await wait(500);
  const fails = JSON.parse(sessionStorage.getItem(FAIL_KEY) ?? '{"n":0,"until":0}') as {
    n: number;
    until: number;
  };
  if (fails.until > Date.now()) {
    return { ok: false, reason: "locked", retryInSeconds: Math.ceil((fails.until - Date.now()) / 1000) };
  }
  if (normaliseCode(code) in MOCK_CODES) {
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

export async function sendAccessRequest(input: {
  code: string;
  name: string;
  mobile: string;
}): Promise<AccessRequest> {
  await wait(600);
  const req: AccessRequest = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    mobile: input.mobile,
    createdAt: Date.now(),
    status: "pending",
  };
  sessionStorage.setItem(REQ_KEY, JSON.stringify(req));
  sessionStorage.setItem(CODE_KEY, input.code);
  return req;
}

/** Mock: approves the request a few seconds after it was sent. */
export async function getRequestStatus(id: string): Promise<AccessRequestStatus> {
  const raw = sessionStorage.getItem(REQ_KEY);
  if (!raw) return "cancelled";
  const req = JSON.parse(raw) as AccessRequest;
  if (req.id !== id) return "cancelled";
  if (Date.now() - req.createdAt > REQUEST_WAIT_MINUTES * 60_000) return "expired";
  if (Date.now() - req.createdAt > MOCK_APPROVE_AFTER_MS) {
    const now = Date.now();
    const session: CustomerSession = {
      name: req.name,
      approvedAt: now,
      expiresAt: now + SESSION_HOURS * 3_600_000,
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    sessionStorage.setItem(VIEW_KEY, MOCK_CODES[sessionStorage.getItem(CODE_KEY) ?? ""] ?? "regular");
    sessionStorage.removeItem(REQ_KEY);
    sessionStorage.removeItem(CODE_KEY);
    return "approved";
  }
  return "pending";
}

export async function cancelAccessRequest(): Promise<void> {
  sessionStorage.removeItem(REQ_KEY);
}

export function getCustomerSession(): CustomerSession | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  const s = JSON.parse(raw) as CustomerSession;
  if (s.expiresAt <= Date.now()) {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
  return s;
}

export function endCustomerSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(VIEW_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

/** Mock only: which price view the current session sees. */
export function mockPriceView(): CustomerType {
  return (sessionStorage.getItem(VIEW_KEY) as CustomerType | null) ?? "regular";
}

/* For useSyncExternalStore: a stable string snapshot of the session. */
const SESSION_EVENT = "vk:session";
export function subscribeSession(cb: () => void): () => void {
  window.addEventListener(SESSION_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SESSION_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
export function sessionSnapshot(): string | null {
  return getCustomerSession() ? sessionStorage.getItem(SESSION_KEY) : null;
}
/** undefined on the server (not known yet), null when there is no session. */
export function serverSessionSnapshot(): string | null | undefined {
  return undefined;
}

/* One-time notice shown on the access page (e.g. after the 2-hour session ends). */
export type GateNotice = "expired" | "signed-out";
const NOTICE_KEY = "vk.notice";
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
