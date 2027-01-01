/**
 * Admin data model: types, constants and pure helpers shared by the panel (browser)
 * and the Worker API. No React and no browser-only APIs here.
 *
 * The data itself lives in D1. The panel gets a synced copy through
 * GET /api/admin/sync (see ./db.ts) and changes it only through
 * POST /api/admin/action (see ./api.ts).
 */
import type { CustomerType, ProductSpec, SiteSettings } from "../types";

export type Role = "super" | "staff" | "accounts";
export type SessionKind = "customer" | Role;

/** New or changed passwords need at least this many characters (sign-in accepts any stored password). */
export const PASSWORD_MIN = 12;
/** New access codes need at least this many characters (existing shorter codes still work). */
export const ACCESS_CODE_MIN = 8;
/** Admin sessions end this long after sign-in (30 days, not renewed by use). */
export const ADMIN_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
/** How long an email link works: Forgot password 60 minutes, sent by the Super Admin 72 hours. */
export const LINK_MS = { reset: 60 * 60_000, admin: 72 * 60 * 60_000 } as const;

/** True for a lower-case login that looks like an email address (so it can get email links). */
export const isEmailLogin = (s: string): boolean =>
  /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s);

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
  /** Photo URLs. First photo is the cover. */
  photos: string[];
  specs: ProductSpec[];
  createdAt: number;
  hidden: boolean;
}

/** A Staff or Accounts login. Passwords are hashed on the server and never sent to the browser. */
export interface TeamMember {
  id: string;
  name: string;
  /** Email address or simple login ID, lower case. */
  login: string;
  role: "staff" | "accounts";
  active: boolean;
  createdAt: number;
  lastLoginAt: number | null;
  /** When the latest invite email was sent; null when they got a typed password. */
  invitedAt: number | null;
  /** When they chose their password with an invite link. */
  inviteUsedAt: number | null;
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
  /** Customers: 2 hours after entry (+ added time). Admin sessions: 30 days after sign-in. null = no end (older admin sessions). */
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

/**
 * Everything the panel shows, as synced from D1 for the signed-in role.
 * Tables a role can't read are empty arrays (codes: empty strings).
 */
export interface DB {
  settings: SiteSettings;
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
  /** Last numbers used (meta sale_no, return_no, product_no). */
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

/** Take units from the warehouses holding the most stock first. null if there isn't enough. */
export function allocate(p: Pick<Product, "stock">, qty: number): { warehouseId: string; qty: number }[] | null {
  const wh = Object.entries(p.stock).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const out: { warehouseId: string; qty: number }[] = [];
  let left = qty;
  for (const [id, n] of wh) {
    if (left <= 0) break;
    const take = Math.min(n, left);
    out.push({ warehouseId: id, qty: take });
    left -= take;
  }
  return left > 0 ? null : out;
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
