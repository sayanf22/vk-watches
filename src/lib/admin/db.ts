/**
 * DEMO DATABASE (frontend phase only).
 *
 * Everything the panels and the catalogue use lives in one object in
 * localStorage, so the demo behaves like the real system across browser tabs:
 * approving a request in the admin tab lets the customer in, a recorded sale
 * lowers stock, stock 0 shows "Sold out".
 *
 * BACKEND PHASE: these tables move to D1 (photos to R2, live approvals and
 * sessions to a Durable Object). Passwords will be hashed on the server and
 * never stored or compared in the browser. Function names stay the same so the
 * screens don't change.
 */
import { useSyncExternalStore } from "react";
import { MOCK_BRANDS, MOCK_CATEGORIES, MOCK_PRODUCTS } from "../mock-products";
import { defaultSettings } from "../settings";
import type { AccessRequestStatus, CustomerType, ProductSpec, SiteSettings } from "../types";

export type Role = "super" | "staff" | "accounts";
export type SessionKind = "customer" | Role;

export interface Warehouse { id: string; name: string; place: string }
export interface Named { id: string; name: string }
export interface PaymentMode { id: string; name: string; active: boolean }

export interface Product {
  id: string;
  code: string;
  name: string;
  brandId: string;
  categoryId: string;
  prices: Record<CustomerType, number>;
  /** Units per warehouse id. */
  stock: Record<string, number>;
  /** URLs or data URLs. First photo is the cover. */
  photos: string[];
  specs: ProductSpec[];
  createdAt: number;
  hidden: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  username: string;
  role: "staff" | "accounts";
  /** DEMO ONLY: plain text. Backend: PBKDF2 hash on the server. */
  password: string;
  active: boolean;
  createdAt: number;
  lastLoginAt: number | null;
}

export interface LoginRequest {
  id: string;
  kind: "customer" | "staff" | "accounts";
  name: string;
  mobile?: string;
  memberId?: string;
  customerType?: CustomerType;
  createdAt: number;
  status: AccessRequestStatus;
  decidedAt?: number;
  sessionId?: string;
  /** Customer session length chosen when approving. */
  durationMs?: number;
}

export interface Session {
  id: string;
  kind: SessionKind;
  name: string;
  mobile?: string;
  memberId?: string;
  customerType?: CustomerType;
  startedAt: number;
  /** null = no expiry (staff, accounts). */
  expiresAt: number | null;
  endedAt?: number;
  endReason?: "logout" | "expired" | "admin";
}

export interface LineItem { productId: string; warehouseId: string; qty: number; rate: number }

export interface Sale {
  id: string;
  no: number;
  at: number;
  customerName: string;
  mobile: string;
  customerType: CustomerType;
  items: LineItem[];
  paymentModeId: string;
  note: string;
  by: string;
}

export interface GoodsReturn {
  id: string;
  no: number;
  at: number;
  saleId: string;
  items: LineItem[];
  reason: string;
  refundModeId: string;
  by: string;
}

export interface StockMove {
  id: string;
  at: number;
  productId: string;
  warehouseId: string;
  qty: number;
  /** adjusted = exact count set after a stock check. */
  reason: "added" | "removed" | "sale" | "return" | "moved-in" | "moved-out" | "adjusted";
  by: string;
  note?: string;
}

export interface DB {
  v: 3;
  settings: SiteSettings & { autoApprove: boolean };
  superAdmin: { name: string; email: string; password: string };
  codes: Record<CustomerType, string>;
  warehouses: Warehouse[];
  categories: Named[];
  brands: Named[];
  paymentModes: PaymentMode[];
  products: Product[];
  team: TeamMember[];
  requests: LoginRequest[];
  sessions: Session[];
  sales: Sale[];
  returns: GoodsReturn[];
  moves: StockMove[];
  counters: { sale: number; ret: number; product: number };
}

export const CUSTOMER_SESSION_MS = 2 * 3_600_000;
const H = 3_600_000;
/** Session lengths the Super Admin can pick when approving a customer. */
export const SESSION_LENGTHS = [
  { ms: 2 * H, label: "2 h" },
  { ms: 4 * H, label: "4 h" },
  { ms: 8 * H, label: "8 h" },
  { ms: 24 * H, label: "1 day" },
];
/** Extra time the Super Admin can add to someone who is online. */
export const EXTENSIONS = [
  { ms: 30 * 60_000, label: "+30 min" },
  { ms: H, label: "+1 h" },
  { ms: 2 * H, label: "+2 h" },
];
export const REQUEST_WAIT_MS = 2 * 60_000;
const AUTO_APPROVE_AFTER_MS = 5000;

export const TYPE_LABEL: Record<CustomerType, string> = {
  wholesale: "Wholesaler",
  reseller: "Reseller",
  regular: "Normal user",
};
export const ROLE_LABEL: Record<Role, string> = { super: "Super Admin", staff: "Staff", accounts: "Accounts" };

export const uid = () => crypto.randomUUID().slice(0, 13);

/* ---------- seed ---------- */

function seed(): DB {
  const now = Date.now();
  const DAY = 86_400_000;
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const categories = MOCK_CATEGORIES.map((n) => ({ id: `cat-${slug(n)}`, name: n }));
  const brands = MOCK_BRANDS.map((n) => ({ id: `br-${slug(n)}`, name: n }));
  const warehouses: Warehouse[] = [
    { id: "wh1", name: "Warehouse 1", place: "Main godown" },
    { id: "wh2", name: "Warehouse 2", place: "City store" },
    { id: "wh3", name: "Warehouse 3", place: "Back store" },
  ];
  const products: Product[] = MOCK_PRODUCTS.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    brandId: `br-${slug(p.brand)}`,
    categoryId: `cat-${slug(p.category)}`,
    prices: { ...p.prices },
    stock: { ...p.stock },
    photos: Array.from({ length: p.photos }, (_, i) => `/demo/${p.id}-${i + 1}.webp`),
    specs: p.specs.map((s) => ({ ...s })),
    createdAt: now - p.daysAgo * DAY,
    hidden: false,
  }));
  const moves: StockMove[] = products.flatMap((p) =>
    Object.entries(p.stock)
      .filter(([, q]) => q > 0)
      .map(([wh, q]) => ({
        id: uid(), at: p.createdAt, productId: p.id, warehouseId: wh, qty: q, reason: "added" as const, by: "Ravi (Staff)",
      })),
  );
  const pm = [
    { id: "pm-cash", name: "Cash", active: true },
    { id: "pm-upi", name: "UPI", active: true },
    { id: "pm-bank", name: "Bank transfer", active: true },
    { id: "pm-card", name: "Card", active: true },
    { id: "pm-credit", name: "Credit (pay later)", active: true },
  ];
  const sales: Sale[] = [
    { id: uid(), no: 1001, at: now - 2 * DAY, customerName: "Mehta Watch House", mobile: "9812345670", customerType: "wholesale",
      items: [{ productId: "meridian-pulse-s", warehouseId: "wh1", qty: 4, rate: 2900 }], paymentModeId: "pm-bank", note: "", by: "Priya (Accounts)" },
    { id: uid(), no: 1002, at: now - DAY, customerName: "Sana Khan", mobile: "9876500011", customerType: "regular",
      items: [{ productId: "kairos-luna-32", warehouseId: "wh1", qty: 1, rate: 6899 }], paymentModeId: "pm-upi", note: "", by: "Priya (Accounts)" },
    { id: uid(), no: 1003, at: now - 3 * 3_600_000, customerName: "Time Zone Resellers", mobile: "9900112233", customerType: "reseller",
      items: [
        { productId: "vantage-chrono-43", warehouseId: "wh3", qty: 1, rate: 8600 },
        { productId: "meridian-band-2", warehouseId: "wh1", qty: 2, rate: 2300 },
      ], paymentModeId: "pm-cash", note: "", by: "Priya (Accounts)" },
  ];
  return {
    v: 3,
    settings: { ...defaultSettings, autoApprove: false },
    superAdmin: { name: "Jash", email: "vkwatches8@gmail.com", password: "demo1234" },
    codes: { wholesale: "VKW-WS26", reseller: "VKW-RS26", regular: "VKW-NU26" },
    warehouses,
    categories,
    brands,
    paymentModes: pm,
    products,
    team: [
      { id: "tm-ravi", name: "Ravi", username: "staff", role: "staff", password: "demo1234", active: true, createdAt: now - 20 * DAY, lastLoginAt: now - DAY },
      { id: "tm-amit", name: "Amit", username: "amit", role: "staff", password: "demo1234", active: false, createdAt: now - 40 * DAY, lastLoginAt: now - 30 * DAY },
      { id: "tm-priya", name: "Priya", username: "accounts", role: "accounts", password: "demo1234", active: true, createdAt: now - 20 * DAY, lastLoginAt: now - 3 * 3_600_000 },
    ],
    requests: [],
    sessions: [
      { id: uid(), kind: "customer", name: "Anil Traders", mobile: "9811122233", customerType: "wholesale", startedAt: now - 50 * 60_000, expiresAt: now + 70 * 60_000 },
      { id: uid(), kind: "customer", name: "Neha Gupta", mobile: "9700011122", customerType: "regular", startedAt: now - 20 * 60_000, expiresAt: now + 100 * 60_000 },
      { id: uid(), kind: "customer", name: "Rohit S", mobile: "9600022211", customerType: "reseller", startedAt: now - 5 * 3_600_000, expiresAt: now - 3 * 3_600_000, endedAt: now - 3 * 3_600_000, endReason: "expired" },
      { id: uid(), kind: "staff", name: "Ravi", memberId: "tm-ravi", startedAt: now - DAY, expiresAt: null },
      { id: uid(), kind: "accounts", name: "Priya", memberId: "tm-priya", startedAt: now - 3 * 3_600_000, expiresAt: null },
    ],
    sales,
    returns: [],
    moves,
    counters: { sale: 1003, ret: 0, product: 6000 },
  };
}

/* ---------- store ---------- */

const KEY = "vk.demo.db";
const EVT = "vk:db";
let cache: { raw: string; db: DB } | null = null;

export function readDB(): DB {
  const raw = localStorage.getItem(KEY);
  if (raw && cache?.raw === raw) return cache.db;
  let db: DB | null = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.v === 3) db = parsed;
    } catch {
      db = null;
    }
  }
  if (!db) {
    db = seed();
    const s = JSON.stringify(db);
    localStorage.setItem(KEY, s);
    cache = { raw: s, db };
    return db;
  }
  cache = { raw: raw!, db };
  return db;
}

export class StorageFullError extends Error {}

/** Change the data. fn edits a copy; return false to skip saving. */
export function writeDB(fn: (d: DB) => void | false): void {
  const d = structuredClone(readDB());
  if (fn(d) === false) return;
  const s = JSON.stringify(d);
  try {
    localStorage.setItem(KEY, s);
  } catch {
    throw new StorageFullError("Browser storage is full. Use smaller photos or reset the demo data.");
  }
  cache = { raw: s, db: d };
  window.dispatchEvent(new Event(EVT));
}

export function subscribeDB(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** null during server render, the data after hydration. */
export function useDB(): DB | null {
  return useSyncExternalStore(subscribeDB, readDB, () => null);
}

export function useSettings(): SiteSettings {
  return useDB()?.settings ?? defaultSettings;
}

export function resetDemoData(): void {
  localStorage.removeItem(KEY);
  cache = null;
  readDB();
  window.dispatchEvent(new Event(EVT));
}

/**
 * Time-based updates: expire 2-minute requests and 2-hour sessions, and the
 * demo auto-approve. Saves only when something changed.
 */
export function housekeep(): void {
  const db = readDB();
  const now = Date.now();
  const needs =
    db.requests.some((r) => r.status === "pending" && (now - r.createdAt > REQUEST_WAIT_MS || (db.settings.autoApprove && now - r.createdAt > AUTO_APPROVE_AFTER_MS))) ||
    db.sessions.some((s) => !s.endedAt && s.expiresAt !== null && s.expiresAt <= now);
  if (!needs) return;
  writeDB((d) => {
    for (const r of d.requests) {
      if (r.status !== "pending") continue;
      if (now - r.createdAt > REQUEST_WAIT_MS) {
        r.status = "expired";
        r.decidedAt = now;
      } else if (d.settings.autoApprove && now - r.createdAt > AUTO_APPROVE_AFTER_MS) {
        approveInto(d, r, now);
      }
    }
    for (const s of d.sessions) {
      if (!s.endedAt && s.expiresAt !== null && s.expiresAt <= now) {
        s.endedAt = s.expiresAt;
        s.endReason = "expired";
      }
    }
  });
}

function approveInto(d: DB, r: LoginRequest, now: number, durationMs = CUSTOMER_SESSION_MS) {
  r.durationMs = durationMs;
  const session: Session = {
    id: uid(),
    kind: r.kind,
    name: r.name,
    mobile: r.mobile,
    memberId: r.memberId,
    customerType: r.customerType,
    startedAt: now,
    expiresAt: r.kind === "customer" ? now + durationMs : null,
  };
  d.sessions.unshift(session);
  r.status = "approved";
  r.decidedAt = now;
  r.sessionId = session.id;
  if (r.memberId) {
    const m = d.team.find((t) => t.id === r.memberId);
    if (m) m.lastLoginAt = now;
  }
}

/* ---------- actions used by the Super Admin ---------- */

export function approveRequest(id: string, durationMs = CUSTOMER_SESSION_MS): void {
  writeDB((d) => {
    const r = d.requests.find((x) => x.id === id);
    if (!r || r.status !== "pending") return false;
    approveInto(d, r, Date.now(), durationMs);
  });
}

/** Give an online customer more time. */
export function extendSession(id: string, ms: number): void {
  writeDB((d) => {
    const s = d.sessions.find((x) => x.id === id);
    if (!s || s.endedAt || s.expiresAt === null) return false;
    s.expiresAt = Math.max(Date.now(), s.expiresAt) + ms;
  });
}

export function rejectRequest(id: string): void {
  writeDB((d) => {
    const r = d.requests.find((x) => x.id === id);
    if (!r || r.status !== "pending") return false;
    r.status = "rejected";
    r.decidedAt = Date.now();
  });
}

export function endSession(id: string, reason: Session["endReason"] = "admin"): void {
  writeDB((d) => {
    const s = d.sessions.find((x) => x.id === id);
    if (!s || s.endedAt) return false;
    s.endedAt = Date.now();
    s.endReason = reason;
  });
}

export function endSessions(match: (s: Session) => boolean): number {
  let n = 0;
  writeDB((d) => {
    const now = Date.now();
    for (const s of d.sessions) {
      if (!s.endedAt && match(s)) {
        s.endedAt = now;
        s.endReason = "admin";
        n++;
      }
    }
    if (n === 0) return false;
  });
  return n;
}

/* ---------- helpers ---------- */

export const isLive = (s: Session, now = Date.now()) => !s.endedAt && (s.expiresAt === null || s.expiresAt > now);

export const totalStock = (p: Product) => Object.values(p.stock).reduce((a, b) => a + b, 0);

export const lineTotal = (items: LineItem[]) => items.reduce((a, i) => a + i.qty * i.rate, 0);

export function nameOf(list: Named[] | Warehouse[] | PaymentMode[], id: string): string {
  return list.find((x) => x.id === id)?.name ?? "Removed";
}

/** Units already returned per productId+warehouseId for a sale. */
export function returnedFor(db: DB, saleId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of db.returns) {
    if (r.saleId !== saleId) continue;
    for (const i of r.items) out[`${i.productId}|${i.warehouseId}`] = (out[`${i.productId}|${i.warehouseId}`] ?? 0) + i.qty;
  }
  return out;
}

const tm = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
export const fmtTime = (t: number) => tm.format(t);
const dt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const d0 = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const fmtDateTime = (t: number) => dt.format(t);
export const fmtDate = (t: number) => d0.format(t);

export function fmtLeft(ms: number): string {
  if (ms <= 0) return "0 min";
  const m = Math.ceil(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m` : `${m} min`;
}

export function fmtAgo(t: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(t);
}
