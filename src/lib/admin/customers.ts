/**
 * Customer profiles and purchase history (pure functions over the synced panel data).
 *
 * One mobile number = one customer. Entering an access code, or an admin adding a
 * customer, first looks for the number and reuses that record, so there are no
 * duplicates. Purchase history is built from the sales that carry the customer's id.
 */
import { digits10 } from "../settings";
import type { CustomerType } from "../types";
import type { Customer, CustomerKind, DB, LineItem, Sale } from "./model";
import { saleNet, saleTotal, returnedValue } from "./money";

const DAY = 86_400_000;
const uid = () => crypto.randomUUID().slice(0, 13);

export const isValidMobile = (m: string) => /^[6-9]\d{9}$/.test(m);

export const findByMobile = (d: DB, mobile: string) => {
  const m = digits10(mobile);
  return m ? d.customers.find((c) => c.mobile === m) : undefined;
};

/** Customer entered a code: reuse the profile with this mobile, or create one. */
export function upsertAccessCustomer(d: DB, input: { name: string; mobile: string; type: CustomerType }, now: number): Customer {
  const found = findByMobile(d, input.mobile);
  if (found) {
    found.lastSeenAt = now;
    found.visits += 1;
    return found;
  }
  const c: Customer = {
    id: uid(), name: input.name.trim(), mobile: digits10(input.mobile), type: input.type, kind: "individual", businessName: "", notes: "",
    createdAt: now, lastSeenAt: now, visits: 1, source: "access",
  };
  d.customers.push(c);
  return c;
}

export interface NewCustomer { name: string; mobile: string; type: CustomerType; kind: CustomerKind; businessName: string; notes: string }

export type AddResult = { ok: true; customer: Customer } | { ok: false; error: string; existing?: Customer };

/** Admin adds a customer. A mobile that already exists returns that customer instead of making a copy. */
export function addCustomer(d: DB, input: NewCustomer, now: number): AddResult {
  const name = input.name.trim();
  if (name.length < 2) return { ok: false, error: "Enter the customer's name." };
  if (!isValidMobile(digits10(input.mobile))) return { ok: false, error: "Enter a valid 10-digit mobile number." };
  const existing = findByMobile(d, input.mobile);
  if (existing) return { ok: false, error: `${existing.name} already has this number.`, existing };
  const c: Customer = {
    id: uid(), name, mobile: digits10(input.mobile), type: input.type, kind: input.kind,
    businessName: input.kind === "business" ? input.businessName.trim() : "", notes: input.notes.trim(),
    createdAt: now, lastSeenAt: null, visits: 0, source: "admin",
  };
  d.customers.push(c);
  return { ok: true, customer: c };
}

/* ---------- purchase history ---------- */

export interface MonthPoint { key: string; label: string; spend: number; orders: number }

export interface CustomerStats {
  orders: Sale[];
  orderCount: number;
  /** Total value of orders after returns. */
  spent: number;
  /** Net amount of orders not paid yet. */
  outstanding: number;
  paid: number;
  avgOrder: number;
  firstAt: number | null;
  lastAt: number | null;
  /** Average days between orders (needs 2+ orders). */
  avgGapDays: number | null;
  ordersPerMonth: number;
  months: MonthPoint[];
  topProducts: { productId: string; qty: number; orders: number; amount: number }[];
  /** Products bought in 2+ different orders. */
  repeatProducts: number;
}

const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short" });

let labels: { month: string; months: { key: string; label: string }[] } = { month: "", months: [] };
/** The last 12 calendar months, oldest first; formatted once per current month. */
function lastMonths(now: number) {
  const cur = new Date(now);
  const month = `${cur.getFullYear()}-${cur.getMonth()}`;
  if (labels.month !== month) {
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = new Date(cur.getFullYear(), cur.getMonth() - 11 + i, 1);
      return { key: `${m.getFullYear()}-${m.getMonth()}`, label: monthFmt.format(m) };
    });
    labels = { month, months };
  }
  return labels.months;
}

/** Each customer's sales, grouped once per synced sales list (each sync makes a new array). */
const salesByCustomer = new WeakMap<DB["sales"], Map<string, Sale[]>>();
function salesOf(d: DB, customerId: string): Sale[] {
  let by = salesByCustomer.get(d.sales);
  if (!by) {
    by = new Map();
    for (const s of d.sales) {
      if (!s.customerId) continue;
      const list = by.get(s.customerId);
      if (list) list.push(s);
      else by.set(s.customerId, [s]);
    }
    salesByCustomer.set(d.sales, by);
  }
  return by.get(customerId) ?? [];
}

export function customerStats(d: DB, customerId: string, now = Date.now()): CustomerStats {
  const orders = [...salesOf(d, customerId)].sort((a, b) => b.at - a.at);
  let spent = 0;
  let outstanding = 0;
  for (const s of orders) {
    const net = saleNet(d, s);
    spent += net;
    if (s.paymentStatus === "unpaid") outstanding += net;
  }
  const asc = [...orders].reverse();
  const gaps = asc.slice(1).map((s, i) => (s.at - asc[i].at) / DAY);
  const firstAt = asc[0]?.at ?? null;
  const months: MonthPoint[] = lastMonths(now).map((m) => ({ ...m, spend: 0, orders: 0 }));
  for (const s of orders) {
    const x = new Date(s.at);
    const key = `${x.getFullYear()}-${x.getMonth()}`;
    const p = months.find((mm) => mm.key === key);
    if (p) {
      p.spend += saleNet(d, s);
      p.orders += 1;
    }
  }
  const prod = new Map<string, { qty: number; orders: Set<string>; amount: number }>();
  for (const s of orders) {
    for (const i of s.items) {
      const e = prod.get(i.productId) ?? { qty: 0, orders: new Set<string>(), amount: 0 };
      e.qty += i.qty;
      e.amount += i.qty * i.rate;
      e.orders.add(s.id);
      prod.set(i.productId, e);
    }
  }
  const topProducts = [...prod.entries()]
    .map(([productId, e]) => ({ productId, qty: e.qty, orders: e.orders.size, amount: e.amount }))
    .sort((a, b) => b.qty - a.qty);
  const monthsActive = firstAt ? Math.max(1, (now - firstAt) / (30.44 * DAY)) : 1;
  return {
    orders,
    orderCount: orders.length,
    spent,
    outstanding,
    paid: spent - outstanding,
    avgOrder: orders.length ? Math.round(spent / orders.length) : 0,
    firstAt,
    lastAt: orders[0]?.at ?? null,
    avgGapDays: gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null,
    ordersPerMonth: orders.length ? Math.round((orders.length / monthsActive) * 10) / 10 : 0,
    months,
    topProducts,
    repeatProducts: topProducts.filter((t) => t.orders >= 2).length,
  };
}

/** Units and value of one sale after returns, for list rows. */
export const saleSummary = (d: DB, s: Sale) => ({
  total: saleTotal(s),
  returned: returnedValue(d, s.id),
  net: saleNet(d, s),
  units: s.items.reduce((a, i: LineItem) => a + i.qty, 0),
});
