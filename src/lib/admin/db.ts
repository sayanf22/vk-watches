/**
 * Panel data store (browser).
 *
 * The data lives in D1. This module keeps a synced copy for the signed-in role:
 *  - startSync() does a full paged load from GET /api/admin/sync, then polls every
 *    15 s while the tab is visible, on focus, and right after every act() (./api.ts).
 *  - Each poll sends the last seq; when nothing changed the server answers {same:true}
 *    after reading one row. Otherwise it sends only rows changed since our cursors,
 *    plus tombstones for deleted rows.
 *  - useDB() keeps its old signature: null until the first full load, then the DB.
 * Pages never write here. Changes go through act() and come back through sync.
 */
import { useSyncExternalStore } from "react";
import { defaultSettings } from "../settings";
import type { CustomerType, SiteSettings } from "../types";
import { markSignedOut } from "./auth";
import type {
  Account,
  Customer,
  DB,
  GoodsReturn,
  MoneyCategory,
  Named,
  PaymentMode,
  Product,
  Recurring,
  Sale,
  Session,
  StockMove,
  TeamMember,
  Txn,
  Warehouse,
} from "./model";

export * from "./model";

/* ---------- tables ---------- */

type Row = Record<string, unknown>;

/** Client key -> SQL table (tombstones carry the SQL name). Same keys as src/server/routes/sync.ts. */
const SQL_TABLE = {
  settings: "settings",
  codes: "access_codes",
  team: "users",
  sessions: "sessions",
  warehouses: "warehouses",
  categories: "categories",
  brands: "brands",
  paymentModes: "payment_modes",
  products: "products",
  stock: "stock",
  moves: "stock_moves",
  customers: "customers",
  sales: "sales",
  returns: "returns",
  accounts: "accounts",
  moneyCategories: "money_categories",
  txns: "txns",
  recurring: "recurring",
  budgets: "budgets",
} as const;
type Key = keyof typeof SQL_TABLE;
const KEYS = Object.keys(SQL_TABLE) as Key[];
const KEY_OF = Object.fromEntries(KEYS.map((k) => [SQL_TABLE[k], k])) as Record<string, Key>;

interface StockRow { productId: string; warehouseId: string; qty: number }
interface Entry { ver: number; ord: number; v: unknown }

const str = (v: unknown) => (v == null ? "" : String(v));
const num = (v: unknown) => Number(v ?? 0) || 0;
const numOrNull = (v: unknown) => (v == null ? null : Number(v));
const opt = <T,>(v: unknown) => (v == null ? undefined : (v as T));
const yes = (v: unknown) => v === 1 || v === true;
function parse<T>(v: unknown, fallback: T): T {
  if (typeof v !== "string") return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

/** Raw sync row (camelCase columns, JSON as text, 0/1 for booleans) -> typed record. */
const MAP: Record<Key, (r: Row) => unknown> = {
  settings: (r) => ({ k: str(r.id), v: str(r.v) }),
  codes: (r) => ({ type: str(r.id), code: str(r.code) }),
  team: (r): TeamMember => ({
    id: str(r.id), name: str(r.name), login: str(r.login), role: r.role === "accounts" ? "accounts" : "staff",
    active: yes(r.active), createdAt: num(r.createdAt), lastLoginAt: numOrNull(r.lastLoginAt),
    invitedAt: numOrNull(r.invitedAt), inviteUsedAt: numOrNull(r.inviteUsedAt),
  }),
  sessions: (r): Session => ({
    id: str(r.id), kind: r.kind as Session["kind"], name: str(r.name), mobile: opt(r.mobile), memberId: opt(r.memberId),
    customerId: opt(r.customerId), customerType: opt(r.customerType), startedAt: num(r.startedAt), expiresAt: numOrNull(r.expiresAt),
    endedAt: opt(r.endedAt), endReason: opt(r.endReason),
  }),
  warehouses: (r): Warehouse => ({ id: str(r.id), name: str(r.name), place: str(r.place) }),
  categories: (r): Named => ({ id: str(r.id), name: str(r.name) }),
  brands: (r): Named => ({ id: str(r.id), name: str(r.name) }),
  paymentModes: (r): PaymentMode => ({ id: str(r.id), name: str(r.name), active: yes(r.active), accountId: (r.accountId as string | null) ?? null }),
  products: (r): Product => ({
    id: str(r.id), code: str(r.code), name: str(r.name), brandId: str(r.brandId),
    categoryIds: parse(r.categoryIds, [] as string[]),
    prices: { wholesale: num(r.pw), reseller: num(r.pr), regular: num(r.pg) },
    stock: {},
    photos: parse(r.photos, [] as string[]),
    specs: parse(r.specs, [] as Product["specs"]),
    createdAt: num(r.createdAt),
    hidden: yes(r.hidden),
  }),
  stock: (r): StockRow => ({ productId: str(r.productId), warehouseId: str(r.warehouseId), qty: num(r.qty) }),
  moves: (r): StockMove => ({
    id: str(r.id), at: num(r.at), productId: str(r.productId), warehouseId: str(r.warehouseId), qty: num(r.qty),
    reason: r.reason as StockMove["reason"], by: str(r.by), note: r.note ? str(r.note) : undefined,
  }),
  customers: (r): Customer => ({
    id: str(r.id), name: str(r.name), mobile: str(r.mobile), type: r.type as CustomerType, kind: r.kind === "business" ? "business" : "individual",
    businessName: str(r.businessName), notes: str(r.notes), createdAt: num(r.createdAt), lastSeenAt: numOrNull(r.lastSeenAt),
    visits: num(r.visits), source: r.source === "access" ? "access" : "admin",
  }),
  sales: (r): Sale => ({
    id: str(r.id), no: num(r.no), at: num(r.at), customerId: str(r.customerId), customerName: str(r.customerName), mobile: str(r.mobile),
    customerType: r.customerType as CustomerType, items: parse(r.items, [] as Sale["items"]),
    paymentStatus: r.paymentStatus === "paid" ? "paid" : "unpaid", paymentModeId: (r.paymentModeId as string | null) ?? null,
    paidAt: opt(r.paidAt), note: str(r.note), by: str(r.by),
  }),
  returns: (r): GoodsReturn => ({
    id: str(r.id), no: num(r.no), at: num(r.at), saleId: str(r.saleId), items: parse(r.items, [] as GoodsReturn["items"]),
    reason: str(r.reason), refundModeId: str(r.refundModeId), by: str(r.by),
  }),
  accounts: (r): Account => ({
    id: str(r.id), name: str(r.name), group: r.group as Account["group"], openingBalance: num(r.openingBalance),
    active: yes(r.active), createdAt: num(r.createdAt),
  }),
  moneyCategories: (r): MoneyCategory => ({
    id: str(r.id), kind: r.kind === "income" ? "income" : "expense", name: str(r.name), system: yes(r.system) || undefined,
  }),
  txns: (r): Txn => ({
    id: str(r.id), at: num(r.at), kind: r.kind as Txn["kind"], amount: num(r.amount), accountId: str(r.accountId),
    toAccountId: opt(r.toAccountId), categoryId: opt(r.categoryId), note: str(r.note), source: r.source as Txn["source"],
    saleId: opt(r.saleId), returnId: opt(r.returnId), recurringId: opt(r.recurringId), occurrence: opt(r.occurrence), by: str(r.by),
  }),
  recurring: (r): Recurring => ({
    id: str(r.id), kind: r.kind as Recurring["kind"], amount: num(r.amount), accountId: str(r.accountId), toAccountId: opt(r.toAccountId),
    categoryId: opt(r.categoryId), note: str(r.note), repeat: r.repeat as Recurring["repeat"], nextAt: num(r.nextAt),
    anchorDay: num(r.anchorDay), endAt: opt(r.endAt), active: yes(r.active), by: str(r.by),
  }),
  budgets: (r) => ({ id: str(r.id), amount: num(r.amount) }),
};

/* ---------- store state ---------- */

type Cursors = Record<string, [number, string]>;
interface SyncResponse {
  same?: boolean;
  seq: number;
  rows?: Record<string, Row[]>;
  cursors?: Cursors;
  more?: boolean;
  counters?: DB["counters"];
}

const emptyTables = () => Object.fromEntries(KEYS.map((k) => [k, new Map<string, Entry>()])) as Record<Key, Map<string, Entry>>;

let tables = emptyTables();
let cursors: Cursors = {};
/** seq of the last complete load; null until the first full load has finished. */
let seq: number | null = null;
let counters: DB["counters"] = { sale: 0, ret: 0, product: 0 };
let db: DB | null = null;
let owner: string | null = null;
/** Bumped by resetStore() so answers for the previous login are dropped. */
let generation = 0;
let running: Promise<void> | null = null;
let again = false;
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};

/** First-load state for the panel: loading until the first full sync, error when it failed (and no data yet). */
export type SyncStatus = "loading" | "ready" | "error";
let status: SyncStatus = "loading";
const statusListeners = new Set<() => void>();
function setStatus(s: SyncStatus): void {
  if (status === s) return;
  status = s;
  for (const l of statusListeners) l();
}

function merge(data: SyncResponse): void {
  const rows = data.rows ?? {};
  for (const k of KEYS) {
    const list = rows[k];
    if (!list) continue;
    const m = tables[k];
    for (const r of list) m.set(str(r.id), { ver: num(r.ver), ord: num(r.ord), v: MAP[k](r) });
  }
  for (const t of rows.tombstones ?? []) {
    const k = KEY_OF[str(t.tbl)];
    if (!k) continue;
    const id = str(t.rowId);
    const cur = tables[k].get(id);
    if (cur && cur.ver > num(t.ver)) continue;
    tables[k].delete(id);
  }
  Object.assign(cursors, data.cursors ?? {});
  if (data.counters) counters = data.counters;
}

function list<T>(k: Key): T[] {
  return [...tables[k].values()].sort((a, b) => a.ord - b.ord).map((e) => e.v as T);
}

function rebuild(): void {
  const settings: SiteSettings = { ...defaultSettings };
  for (const { k, v } of list<{ k: string; v: string }>("settings")) if (k in settings) settings[k as keyof SiteSettings] = v;
  const codes: Record<CustomerType, string> = { wholesale: "", reseller: "", regular: "" };
  for (const { type, code } of list<{ type: CustomerType; code: string }>("codes")) if (type in codes) codes[type] = code;
  const stock = new Map<string, Record<string, number>>();
  for (const s of list<StockRow>("stock")) {
    const m = stock.get(s.productId) ?? {};
    m[s.warehouseId] = s.qty;
    stock.set(s.productId, m);
  }
  const budgets: Record<string, number> = {};
  for (const b of list<{ id: string; amount: number }>("budgets")) budgets[b.id] = b.amount;

  db = {
    settings,
    codes,
    warehouses: list("warehouses"),
    categories: list("categories"),
    brands: list("brands"),
    paymentModes: list("paymentModes"),
    products: list<Product>("products")
      .map((p) => ({ ...p, stock: stock.get(p.id) ?? {} }))
      .sort((a, b) => b.createdAt - a.createdAt),
    customers: list("customers"),
    team: list("team"),
    sessions: list("sessions"),
    sales: list<Sale>("sales").sort((a, b) => a.at - b.at),
    returns: list<GoodsReturn>("returns").sort((a, b) => a.at - b.at),
    moves: list<StockMove>("moves").sort((a, b) => b.at - a.at),
    accounts: list("accounts"),
    moneyCategories: list("moneyCategories"),
    txns: list<Txn>("txns").sort((a, b) => a.at - b.at),
    recurring: list("recurring"),
    budgets,
    counters: { ...counters },
  };
  setStatus("ready");
  emit();
}

const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** One sync: pages until the server has nothing more. */
async function pull(): Promise<void> {
  const gen = generation;
  let paging = false;
  // The server sends at most 700 rows per page.
  for (let page = 0; page < 1000; page++) {
    const qs = new URLSearchParams();
    if (seq !== null && !paging) qs.set("seq", String(seq));
    if (Object.keys(cursors).length) qs.set("c", b64url(JSON.stringify(cursors)));
    const r = await fetch(`/api/admin/sync?${qs}`, { credentials: "same-origin", cache: "no-store" });
    if (gen !== generation) return;
    if (r.status === 401) {
      resetStore();
      markSignedOut();
      return;
    }
    if (!r.ok) throw new Error(`sync failed (${r.status})`);
    const data = (await r.json()) as SyncResponse;
    if (gen !== generation) return;
    if (data.same) return;
    merge(data);
    if (!data.more) {
      seq = data.seq;
      rebuild();
      return;
    }
    paging = true;
  }
}

/** Fetches changes now. Calls made while a sync is running wait for one more pass. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await pull();
      } while (again);
    } catch (e) {
      // Only the first load shows an error; later failures keep the data and retry on the next tick.
      if (db === null) setStatus("error");
      throw e;
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Starts syncing for this admin session. Returns a stop function (timers and listeners only). */
export function startSync(sessionId: string): () => void {
  if (owner !== sessionId) {
    resetStore();
    owner = sessionId;
  }
  const tick = () => {
    if (document.visibilityState === "visible") syncNow().catch(() => {});
  };
  syncNow().catch(() => {});
  const id = setInterval(tick, 15_000);
  window.addEventListener("focus", tick);
  document.addEventListener("visibilitychange", tick);
  return () => {
    clearInterval(id);
    window.removeEventListener("focus", tick);
    document.removeEventListener("visibilitychange", tick);
  };
}

/** Forgets all synced data (sign-out, or the server said the session ended). */
export function resetStore(): void {
  generation++;
  tables = emptyTables();
  cursors = {};
  seq = null;
  counters = { sale: 0, ret: 0, product: 0 };
  owner = null;
  setStatus("loading");
  if (db !== null) {
    db = null;
    emit();
  }
}

/** Tries the first load again after an error (the "Try again" button). */
export function retrySync(): Promise<void> {
  setStatus("loading");
  return syncNow().catch(() => {});
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** null during server render and until the first full sync, then the synced data. */
export function useDB(): DB | null {
  return useSyncExternalStore(subscribe, () => db, () => null);
}

function subscribeStatus(cb: () => void): () => void {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

/** "loading" during server render and until the first full sync; "error" when the first load failed. */
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeStatus, () => status, () => "loading");
}

/* ---------- public settings (customer site) ---------- */

let pub: SiteSettings | null = null;
let pubLoading = false;
const pubListeners = new Set<() => void>();

/** Contact details from GET /api/public/settings or the catalogue response. */
export function setPublicSettings(s: Partial<SiteSettings>): void {
  const next = { ...defaultSettings, ...s };
  if (pub && JSON.stringify(pub) === JSON.stringify(next)) return;
  pub = next;
  for (const l of pubListeners) l();
}

function subscribePublic(cb: () => void): () => void {
  pubListeners.add(cb);
  if (!pub && !pubLoading) {
    pubLoading = true;
    fetch("/api/public/settings", { credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<SiteSettings>) : null))
      .then((s) => {
        // This answer may come from the browser cache (max-age 60 s), so it must not
        // replace fresher details that the catalogue response has set meanwhile.
        if (s && !pub) setPublicSettings(s);
      })
      .catch(() => {})
      .finally(() => {
        pubLoading = false;
      });
  }
  return () => {
    pubListeners.delete(cb);
  };
}

/** Contact details: synced panel data, else the public settings, else the defaults. */
export function useSettings(): SiteSettings {
  const d = useDB();
  const p = useSyncExternalStore(subscribePublic, () => pub, () => null);
  return d?.settings ?? p ?? defaultSettings;
}
