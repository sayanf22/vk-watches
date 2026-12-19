/**
 * Admin sign-in (Super Admin, Staff, Accounts).
 *
 * - Super Admin: email + password.
 * - Staff / Accounts: login ID + password created by the Super Admin. Signed in
 *   until they log out or the Super Admin logs them out (Who's online).
 * - 5 wrong tries lock sign-in for 1 minute.
 * - There is no approval step for anyone (V2).
 *
 * FRONTEND PHASE: checked against the demo database in this browser.
 * BACKEND PHASE: POST /api/admin/login on the Worker (PBKDF2 hashes, rate limit,
 * httpOnly __Host- cookie). The admin pages then return 404 without a session.
 */
import { useMemo, useSyncExternalStore } from "react";
import { isLive, readDB, subscribeDB, uid, writeDB, type Role, type Session } from "./db";

const PTR = "vk.admin.session";
const FAILS = "vk.admin.fails";
const EVT = "vk:admin";

export type SignInResult = { ok: true; role: Role } | { ok: false; error: string };

export function signIn(identifier: string, password: string): SignInResult {
  const fails = JSON.parse(sessionStorage.getItem(FAILS) ?? '{"n":0,"until":0}') as { n: number; until: number };
  if (fails.until > Date.now()) {
    return { ok: false, error: `Too many tries. Wait ${Math.ceil((fails.until - Date.now()) / 1000)} seconds.` };
  }
  const id = identifier.trim().toLowerCase();
  const db = readDB();
  const fail = (): SignInResult => {
    const n = fails.n + 1;
    const until = n >= 5 ? Date.now() + 60_000 : 0;
    sessionStorage.setItem(FAILS, JSON.stringify({ n: until ? 0 : n, until }));
    return { ok: false, error: until ? "Too many tries. Wait 60 seconds." : "Wrong login ID or password." };
  };

  if (id === db.superAdmin.email.toLowerCase()) {
    if (password !== db.superAdmin.password) return fail();
    const s: Session = { id: uid(), kind: "super", name: db.superAdmin.name, startedAt: Date.now(), expiresAt: null };
    writeDB((d) => {
      d.sessions.unshift(s);
    });
    setPointer(s.id);
    sessionStorage.removeItem(FAILS);
    return { ok: true, role: "super" };
  }

  const m = db.team.find((t) => t.username.toLowerCase() === id);
  if (!m || m.password !== password) return fail();
  sessionStorage.removeItem(FAILS);
  if (!m.active) return { ok: false, error: "This login is turned off. Ask the Super Admin to turn it on." };
  const now = Date.now();
  const s: Session = { id: uid(), kind: m.role, name: m.name, memberId: m.id, startedAt: now, expiresAt: null };
  writeDB((d) => {
    d.sessions.unshift(s);
    const mm = d.team.find((t) => t.id === m.id);
    if (mm) mm.lastLoginAt = now;
  });
  setPointer(s.id);
  return { ok: true, role: m.role };
}

function setPointer(id: string) {
  sessionStorage.setItem(PTR, id);
  window.dispatchEvent(new Event(EVT));
}

export function signOut(): void {
  const id = sessionStorage.getItem(PTR);
  if (id) {
    writeDB((d) => {
      const s = d.sessions.find((x) => x.id === id);
      if (!s || s.endedAt) return false;
      s.endedAt = Date.now();
      s.endReason = "logout";
    });
  }
  sessionStorage.removeItem(PTR);
  window.dispatchEvent(new Event(EVT));
}

export interface AdminSession {
  sessionId: string;
  role: Role;
  name: string;
  memberId?: string;
}

function snapshot(): string | null {
  const id = sessionStorage.getItem(PTR);
  if (!id) return null;
  const s = readDB().sessions.find((x) => x.id === id);
  if (!s || s.kind === "customer" || !isLive(s)) return null;
  const a: AdminSession = { sessionId: s.id, role: s.kind, name: s.name, memberId: s.memberId };
  return JSON.stringify(a);
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  const off = subscribeDB(cb);
  return () => {
    window.removeEventListener(EVT, cb);
    off();
  };
}

/** undefined while rendering on the server, null when signed out. */
export function useAdminSession(): AdminSession | null | undefined {
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, snapshot, () => undefined);
  return useMemo((): AdminSession | null | undefined => (raw ? (JSON.parse(raw) as AdminSession) : (raw as null | undefined)), [raw]);
}

/** Who did something, for records ("Priya (Accounts)"). */
export function byLine(a: AdminSession): string {
  return `${a.name} (${a.role === "super" ? "Super Admin" : a.role === "staff" ? "Staff" : "Accounts"})`;
}
