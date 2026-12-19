/**
 * DEMO DATABASE (frontend phase only).
 *
 * Everything the panels and the catalogue use lives in one object in
 * localStorage, so the demo behaves like the real system across browser tabs:
 * a customer entering a code appears in Customers and Who's online, a recorded
 * sale lowers stock and posts its payment to Money Manager, stock 0 shows
 * "Sold out".
 *
 * BACKEND PHASE: these tables move to D1 (photos to R2, live sessions to a
 * Durable Object). Passwords will be hashed on the server and never stored or
 * compared in the browser. Function names stay the same so screens don't change.
 *
 * V2 (v4 format): customer approval removed, customers table, product
 * multi-category, sale payment status, money accounts / transactions / budgets /
 * recurring. Data saved in the v3 format is upgraded in place (see migrate).
 */
import { useSyncExternalStore } from "react";
import { MOCK_BRANDS, MOCK_PRODUCTS } from "../mock-products";
import { defaultSettings } from "../settings";
import type { CustomerType, ProductSpec, SiteSettings } from "../types";
import { PM_ACCOUNT, defaultAccounts, defaultMoneyCategories, postRefund, postSalePayment, runRecurring, seedMoney } from "./money";

export type Role = "super" | "staff" | "accounts";
export type SessionKind = "customer" | Role;

export interface Warehouse { id: string; name: string; place: string }
export interface Named { id: string; name: string }
/** accountId = the Money Manager account that receives this kind of payment. */
export interface PaymentMode { id: string; name: string; active: boolean; accountId: string | null }

export interface Product {
  id: string;
  code: string;
  name: string;
  brandId: string;
  /** A watch can sit in several categories, e.g. Men and Premium Range. First = main category. */
  categoryIds: string[];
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

export type CustomerKind = "individual" | "business";

/** A customer profile. Created by entering an access code, or by an admin (e.g. B2B accounts). */
export interface Customer {
  id: string;
  name: string;
  /** 10 digits. Unique: it is how repeat customers are recognised. */
  mobile: string;
  /** Default price type for sales to this customer. */
  type: CustomerType;
  kind: CustomerKind;
  businessName: string;
  notes: string;
  createdAt: number;
  lastSeenAt: number | null;
  visits: number;
  source: "access" | "admin";
}

export interface Session {
  id: string;
  kind: SessionKind;
  name: string;
  mobile?: string;
  memberId?: string;
  customerId?: string;
  customerType?: CustomerType;
  startedAt: number;
  /** null = no expiry (staff, accounts). */
  expiresAt: number | null;
  endedAt?: number;
  endReason?: "logout" | "expired" | "admin";
}

export interface LineItem { productId: string; warehouseId: string; qty: number; rate: number }

export type PaymentStatus = "paid" | "unpaid";

export interface Sale {
  id: string;
  no: number;
  at: number;
  customerId: string;
  /** Snapshot at the time of sale. */
  customerName: string;
  mobile: string;
  customerType: CustomerType;
  items: LineItem[];
  paymentStatus: PaymentStatus;
  /** How it was paid. null while not paid. */
  paymentModeId: string | null;
  paidAt?: number;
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
  /** "" when the sale was not paid, so no money moves. */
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

/* ---- Money Manager ---- */
export type AccountGroup = "cash" | "bank" | "wallet" | "card";
export interface Account { id: string; name: string; group: AccountGroup; openingBalance: number; active: boolean; createdAt: number }
export interface MoneyCategory { id: string; kind: "income" | "expense"; name: string; system?: boolean }
export type TxnKind = "income" | "expense" | "transfer";
export interface Txn {
  id: string;
  at: number;
  kind: TxnKind;
  amount: number;
  /** Income goes into it, expense comes out of it, transfer comes out of it. */
  accountId: string;
  /** Transfers only. */
  toAccountId?: string;
  categoryId?: string;
  note: string;
  /** sale / refund rows are posted by Sales and Returns and can't be edited here. */
  source: "manual" | "sale" | "refund" | "recurring";
  saleId?: string;
  returnId?: string;
  recurringId?: string;
  /** recurringId:day, so a repeat is never posted twice. */
  occurrence?: string;
  by: string;
}
export type Repeat = "weekly" | "monthly" | "yearly";
export interface Recurring {
  id: string;
  kind: TxnKind;
  amount: number;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  repeat: Repeat;
  /** Next date it will be posted. */
  nextAt: number;
  /** Day of month it started on (so the 31st doesn't drift to the 28th). */
  anchorDay: number;
  endAt?: number;
  active: boolean;
  by: string;
}

export interface DB {
  v: 4;
  settings: SiteSettings;
  superAdmin: { name: string; email: string; password: string };
  codes: Record<CustomerType, string>;
  warehouses: Warehouse[];
  categories: Named[];
  brands: Named[];
  paymentModes: PaymentMode[];
  products: Product[];
  customers: Customer[];
  team: TeamMember[];
  sessions: Session[];
  sales: Sale[];
  returns: GoodsReturn[];
  moves: StockMove[];
  accounts: Account[];
  moneyCategories: MoneyCategory[];
  txns: Txn[];
  recurring: Recurring[];
  /** Monthly budget per expense category id, plus "total". Applies to every month. */
  budgets: Record<string, number>;
  counters: { sale: number; ret: number; product: number };
}

export const CUSTOMER_SESSION_MS = 2 * 3_600_000;
const H = 3_600_000;
/** Extra time the Super Admin can add to someone who is online. */
export const EXTENSIONS = [
  { ms: 30 * 60_000, label: "+30 min" },
  { ms: H, label: "+1 h" },
  { ms: 2 * H, label: "+2 h" },
];

export const TYPE_LABEL: Record<CustomerType, string> = {
  wholesale: "Wholesaler",
  reseller: "Reseller",
  regular: "Normal user",
};
export const ROLE_LABEL: Record<Role, string> = { super: "Super Admin", staff: "Staff", accounts: "Accounts" };

/** Customer-facing categories, always shown in this order. */
export const CORE_CATEGORIES = ["Unisex", "Men", "Women", "Premium Range"];
export const PREMIUM_FROM = 9500;

export const uid = () => crypto.randomUUID().slice(0, 13);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const DAY = 86_400_000;

/* ---------- seed ---------- */

function seed(): DB {
  const now = Date.now();
  const categories: Named[] = [...CORE_CATEGORIES, "Smart"].map((n) => ({ id: `cat-${slug(n)}`, name: n }));
  const brands = MOCK_BRANDS.map((n) => ({ id: `br-${slug(n)}`, name: n }));
  const warehouses: Warehouse[] = [
    { id: "wh1", name: "Warehouse 1", place: "Main godown" },
    { id: "wh2", name: "Warehouse 2", place: "City store" },
    { id: "wh3", name: "Warehouse 3", place: "Back store" },
  ];
  const products: Product[] = MOCK_PRODUCTS.map((p) => {
    const cats = [`cat-${slug(p.category)}`];
    if (p.prices.regular >= PREMIUM_FROM) cats.push("cat-premium-range");
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      brandId: `br-${slug(p.brand)}`,
      categoryIds: cats,
      prices: { ...p.prices },
      stock: { ...p.stock },
      photos: Array.from({ length: p.photos }, (_, i) => `/demo/${p.id}-${i + 1}.webp`),
      specs: p.specs.map((s) => ({ ...s })),
      createdAt: now - p.daysAgo * DAY,
      hidden: false,
    };
  });
  const moves: StockMove[] = products.flatMap((p) =>
    Object.entries(p.stock)
      .filter(([, q]) => q > 0)
      .map(([wh, q]) => ({
        id: uid(), at: p.createdAt, productId: p.id, warehouseId: wh, qty: q, reason: "added" as const, by: "Ravi (Staff)",
      })),
  );
  const paymentModes: PaymentMode[] = [
    { id: "pm-cash", name: "Cash", active: true, accountId: PM_ACCOUNT["pm-cash"] },
    { id: "pm-upi", name: "UPI", active: true, accountId: PM_ACCOUNT["pm-upi"] },
    { id: "pm-bank", name: "Bank transfer", active: true, accountId: PM_ACCOUNT["pm-bank"] },
    { id: "pm-card", name: "Card", active: true, accountId: PM_ACCOUNT["pm-card"] },
  ];

  const mk = (id: string, name: string, mobile: string, type: CustomerType, kind: CustomerKind, daysAgo: number, visits: number): Customer => ({
    id, name, mobile, type, kind, businessName: kind === "business" ? name : "", notes: "",
    createdAt: now - daysAgo * DAY, lastSeenAt: now - 3600_000, visits, source: "admin",
  });
  const customers: Customer[] = [
    mk("cu-mehta", "Mehta Watch House", "9812345670", "wholesale", "business", 120, 9),
    mk("cu-anil", "Anil Traders", "9811122233", "wholesale", "business", 90, 6),
    mk("cu-timezone", "Time Zone Resellers", "9900112233", "reseller", "business", 100, 7),
    mk("cu-sana", "Sana Khan", "9876500011", "regular", "individual", 80, 3),
    mk("cu-neha", "Neha Gupta", "9700011122", "regular", "individual", 40, 2),
    mk("cu-rohit", "Rohit S", "9600022211", "reseller", "individual", 30, 1),
  ];

  const prod = (id: string) => MOCK_PRODUCTS.find((p) => p.id === id)!;
  let no = 980;
  const mkSale = (cu: Customer, daysAgo: number, lines: [string, number][], mode: string | null, hoursAgo = 0): Sale => {
    const at = now - daysAgo * DAY - hoursAgo * H;
    return {
      id: uid(), no: ++no, at, customerId: cu.id, customerName: cu.name, mobile: cu.mobile, customerType: cu.type,
      items: lines.map(([pid, qty]) => ({ productId: pid, warehouseId: "wh1", qty, rate: prod(pid).prices[cu.type] })),
      paymentStatus: mode ? "paid" : "unpaid", paymentModeId: mode, paidAt: mode ? at : undefined, note: "", by: "Priya (Accounts)",
    };
  };
  const [mehta, anil, tz, sana, neha] = customers;
  const sales: Sale[] = [
    mkSale(mehta, 96, [["meridian-pulse-s", 6], ["meridian-band-2", 4]], "pm-bank"),
    mkSale(tz, 82, [["vantage-chrono-43", 2], ["northline-field-42", 2]], "pm-upi"),
    mkSale(anil, 58, [["aurel-heritage-40", 3]], "pm-bank"),
    mkSale(sana, 71, [["aurel-petite-28", 1]], "pm-upi"),
    mkSale(mehta, 63, [["meridian-pulse-s", 5], ["vantage-slim-39", 2]], "pm-bank"),
    mkSale(tz, 49, [["aurel-grand-42", 1], ["kairos-quad-34", 2]], "pm-bank"),
    mkSale(mehta, 34, [["meridian-pulse-s", 8]], "pm-bank"),
    mkSale(anil, 21, [["northline-pilot-41", 2], ["kairos-atlas-40", 1]], "pm-cash"),
    mkSale(neha, 12, [["kairos-luna-32", 1]], "pm-upi"),
    mkSale(tz, 18, [["vantage-chrono-43", 1], ["meridian-band-2", 5]], "pm-bank"),
    mkSale(mehta, 2, [["meridian-pulse-s", 4]], "pm-bank"),
    mkSale(sana, 1, [["kairos-luna-32", 1]], "pm-upi"),
    mkSale(tz, 0, [["vantage-chrono-43", 1], ["meridian-band-2", 2]], null, 3),
  ];
  sales.sort((a, b) => a.at - b.at);
  sales.forEach((s, i) => (s.no = 1001 + i - 10));
  const last = sales[sales.length - 1].no;

  const db: DB = {
    v: 4,
    settings: { ...defaultSettings },
    superAdmin: { name: "Jash", email: "vkwatches8@gmail.com", password: "demo1234" },
    codes: { wholesale: "VKW-WS26", reseller: "VKW-RS26", regular: "VKW-NU26" },
    warehouses,
    categories,
    brands,
    paymentModes,
    products,
    customers,
    team: [
      { id: "tm-ravi", name: "Ravi", username: "staff", role: "staff", password: "demo1234", active: true, createdAt: now - 20 * DAY, lastLoginAt: now - DAY },
      { id: "tm-amit", name: "Amit", username: "amit", role: "staff", password: "demo1234", active: false, createdAt: now - 40 * DAY, lastLoginAt: now - 30 * DAY },
      { id: "tm-priya", name: "Priya", username: "accounts", role: "accounts", password: "demo1234", active: true, createdAt: now - 20 * DAY, lastLoginAt: now - 3 * H },
    ],
    sessions: [
      { id: uid(), kind: "customer", name: "Anil Traders", mobile: "9811122233", customerId: "cu-anil", customerType: "wholesale", startedAt: now - 50 * 60_000, expiresAt: now + 70 * 60_000 },
      { id: uid(), kind: "customer", name: "Neha Gupta", mobile: "9700011122", customerId: "cu-neha", customerType: "regular", startedAt: now - 20 * 60_000, expiresAt: now + 100 * 60_000 },
      { id: uid(), kind: "customer", name: "Rohit S", mobile: "9600022211", customerId: "cu-rohit", customerType: "reseller", startedAt: now - 5 * H, expiresAt: now - 3 * H, endedAt: now - 3 * H, endReason: "expired" },
      { id: uid(), kind: "staff", name: "Ravi", memberId: "tm-ravi", startedAt: now - DAY, expiresAt: null },
      { id: uid(), kind: "accounts", name: "Priya", memberId: "tm-priya", startedAt: now - 3 * H, expiresAt: null },
    ],
    sales,
    returns: [],
    moves,
    accounts: defaultAccounts(now),
    moneyCategories: defaultMoneyCategories(),
    txns: [],
    recurring: [],
    budgets: {},
    counters: { sale: last, ret: 0, product: 6000 },
  };
  for (const s of sales) postSalePayment(db, s, s.paidAt ?? s.at, s.by);
  seedMoney(db, now);
  return db;
}

/* ---------- upgrade from the v3 format ---------- */

type V3 = Omit<DB, "v" | "customers" | "accounts" | "moneyCategories" | "txns" | "recurring" | "budgets" | "products" | "sales" | "paymentModes" | "settings"> & {
  v: 3;
  settings: SiteSettings & { autoApprove?: boolean };
  products: (Omit<Product, "categoryIds"> & { categoryId: string })[];
  sales: (Omit<Sale, "customerId" | "paymentStatus" | "paymentModeId"> & { paymentModeId: string })[];
  paymentModes: { id: string; name: string; active: boolean }[];
  requests?: unknown;
};

/** Keeps every product, price, stock count, sale, team member and code; adds what V2 needs. */
function migrate(old: V3): DB {
  const now = Date.now();
  const d = old as unknown as DB & { requests?: unknown };
  const db = d as DB;
  const customers: Customer[] = [];
  const byKey = new Map<string, Customer>();
  const mkCustomer = (name: string, mobile: string, type: CustomerType, at: number): Customer => {
    const key = mobile || name.toLowerCase();
    let c = byKey.get(key);
    if (!c) {
      c = {
        id: uid(), name, mobile, type, kind: "individual", businessName: "", notes: "",
        createdAt: at, lastSeenAt: at, visits: 1, source: "access",
      };
      byKey.set(key, c);
      customers.push(c);
    }
    return c;
  };
  for (const s of old.sessions) if (s.kind === "customer" && s.mobile) {
    const c = mkCustomer(s.name, s.mobile, s.customerType ?? "regular", s.startedAt);
    s.customerId = c.id;
  }
  const sales: Sale[] = old.sales.map((s) => {
    const c = mkCustomer(s.customerName, s.mobile, s.customerType, s.at);
    return { ...s, customerId: c.id, paymentStatus: "paid" as const, paymentModeId: s.paymentModeId, paidAt: s.at };
  });
  const categories = old.categories.slice();
  for (const n of CORE_CATEGORIES) if (!categories.some((c) => c.name === n)) categories.push({ id: `cat-${slug(n)}`, name: n });
  const premiumId = categories.find((c) => c.name === "Premium Range")!.id;
  const products: Product[] = old.products.map(({ categoryId, ...p }) => {
    const ids = [categoryId];
    if (p.prices.regular >= PREMIUM_FROM && !ids.includes(premiumId)) ids.push(premiumId);
    return { ...p, categoryIds: ids };
  });
  const paymentModes: PaymentMode[] = old.paymentModes.map((m) => ({
    ...m,
    accountId: PM_ACCOUNT[m.id] ?? null,
    // "Credit (pay later)" is replaced by the Not Paid status.
    active: m.id === "pm-credit" ? false : m.active,
  }));
  const { autoApprove: _autoApprove, ...settings } = old.settings;
  void _autoApprove;
  Object.assign(db, {
    v: 4,
    settings,
    categories,
    products,
    sales,
    paymentModes,
    customers,
    accounts: defaultAccounts(now),
    moneyCategories: defaultMoneyCategories(),
    txns: [],
    recurring: [],
    budgets: {},
  });
  delete d.requests;
  for (const s of db.sales) postSalePayment(db, s, s.paidAt ?? s.at, s.by);
  for (const r of db.returns) {
    const sale = db.sales.find((x) => x.id === r.saleId);
    if (sale) postRefund(db, r, sale);
  }
  return db;
}

/* ---------- store ---------- */

const KEY = "vk.demo.db";
const EVT = "vk:db";
let cache: { raw: string; db: DB } | null = null;

function save(db: DB): string {
  const s = JSON.stringify(db);
  localStorage.setItem(KEY, s);
  cache = { raw: s, db };
  return s;
}

export function readDB(): DB {
  const raw = localStorage.getItem(KEY);
  if (raw && cache?.raw === raw) return cache.db;
  let db: DB | null = null;
  let upgraded = false;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { v?: number };
      if (parsed.v === 4) db = parsed as DB;
      else if (parsed.v === 3) {
        db = migrate(parsed as unknown as V3);
        upgraded = true;
      }
    } catch {
      db = null;
    }
  }
  if (!db) {
    db = seed();
    save(db);
    return db;
  }
  if (upgraded) save(db);
  else cache = { raw: raw!, db };
  return db;
}

export class StorageFullError extends Error {}

/** Change the data. fn edits a copy; return false to skip saving. */
export function writeDB(fn: (d: DB) => void | false): void {
  const d = structuredClone(readDB());
  if (fn(d) === false) return;
  try {
    save(d);
  } catch {
    throw new StorageFullError("Browser storage is full. Use smaller photos or reset the demo data.");
  }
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
 * Time-based updates: end expired 2-hour sessions and post due recurring
 * transactions. Saves only when something changed.
 */
export function housekeep(): void {
  const db = readDB();
  const now = Date.now();
  const needs =
    db.sessions.some((s) => !s.endedAt && s.expiresAt !== null && s.expiresAt <= now) ||
    db.recurring.some((r) => r.active && r.nextAt <= now);
  if (!needs) return;
  writeDB((d) => {
    for (const s of d.sessions) {
      if (!s.endedAt && s.expiresAt !== null && s.expiresAt <= now) {
        s.endedAt = s.expiresAt;
        s.endReason = "expired";
      }
    }
    runRecurring(d, now);
  });
}

/* ---------- actions ---------- */

/** Give an online customer more time. */
export function extendSession(id: string, ms: number): void {
  writeDB((d) => {
    const s = d.sessions.find((x) => x.id === id);
    if (!s || s.endedAt || s.expiresAt === null) return false;
    s.expiresAt = Math.max(Date.now(), s.expiresAt) + ms;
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

/** Main category name (first one). */
export const primaryCategory = (db: DB, p: Product) => nameOf(db.categories, p.categoryIds[0] ?? "");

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
