/**
 * Money Manager logic (pure functions over the demo database).
 *
 * Rules that keep the books correct:
 *  - An account balance is never stored. It is always opening balance + every
 *    transaction that touches the account, so it can't drift.
 *  - A paid sale posts exactly one income row (found by saleId). A refund posts
 *    exactly one expense row (found by returnId). Posting twice does nothing.
 *  - A sale that is Not Paid posts nothing. When it is marked paid, it posts the
 *    amount still due (sale total minus anything already returned).
 *  - Rows posted by Sales / Returns are locked in Money Manager. They are changed
 *    from Sales / Returns, never edited here.
 *  - A recurring transaction posts at most once per due date (occurrence key).
 *
 * Type-only imports from ./model keep this file free of React and of a runtime import cycle.
 */
import type { Account, DB, GoodsReturn, MoneyCategory, Recurring, Repeat, Sale, Txn } from "./model";

const DAY = 86_400_000;
const uid = () => crypto.randomUUID().slice(0, 13);

export const MC = { sales: "mc-sales", refund: "mc-refunds", otherIn: "mc-other-income" } as const;

/** Which account each payment mode pays into (seed and upgrade). */
export const PM_ACCOUNT: Record<string, string | null> = {
  "pm-cash": "acc-cash",
  "pm-upi": "acc-upi",
  "pm-bank": "acc-bank",
  "pm-card": "acc-bank",
  "pm-credit": null,
};

export const defaultAccounts = (now: number): Account[] => [
  { id: "acc-cash", name: "Cash in hand", group: "cash", openingBalance: 40000, active: true, createdAt: now },
  { id: "acc-bank", name: "Bank account", group: "bank", openingBalance: 500000, active: true, createdAt: now },
  { id: "acc-upi", name: "UPI wallet", group: "wallet", openingBalance: 30000, active: true, createdAt: now },
];

export const defaultMoneyCategories = (): MoneyCategory[] => [
  { id: MC.sales, kind: "income", name: "Sales", system: true },
  { id: MC.otherIn, kind: "income", name: "Other income" },
  { id: "mc-stock", kind: "expense", name: "Stock purchase" },
  { id: "mc-rent", kind: "expense", name: "Rent" },
  { id: "mc-salary", kind: "expense", name: "Salary" },
  { id: "mc-utilities", kind: "expense", name: "Electricity & water" },
  { id: "mc-transport", kind: "expense", name: "Transport" },
  { id: "mc-packaging", kind: "expense", name: "Packaging" },
  { id: "mc-marketing", kind: "expense", name: "Marketing" },
  { id: "mc-repairs", kind: "expense", name: "Repairs" },
  { id: MC.refund, kind: "expense", name: "Sales refunds", system: true },
  { id: "mc-other", kind: "expense", name: "Other" },
];

export const ACCOUNT_GROUP_LABEL = { cash: "Cash", bank: "Bank", wallet: "Wallet / UPI", card: "Card" } as const;

const sum = (items: { qty: number; rate: number }[]) => items.reduce((a, i) => a + i.qty * i.rate, 0);
export const saleTotal = (s: Pick<Sale, "items">) => sum(s.items);
export const returnedValue = (d: DB, saleId: string) => d.returns.filter((r) => r.saleId === saleId).reduce((a, r) => a + sum(r.items), 0);
/** What the customer really owes / paid for this sale after returns. */
export const saleNet = (d: DB, s: Sale) => Math.max(0, saleTotal(s) - returnedValue(d, s.id));

export const accountOfMode = (d: DB, modeId: string | null | undefined): string | null =>
  (modeId && d.paymentModes.find((m) => m.id === modeId)?.accountId) || null;

/* ---------- posting from Sales / Returns ---------- */

/** One income row per paid sale. Returns false if nothing was posted. */
export function postSalePayment(d: DB, sale: Sale, at: number, by: string): boolean {
  if (sale.paymentStatus !== "paid") return false;
  if (d.txns.some((t) => t.source === "sale" && t.saleId === sale.id)) return false;
  const accountId = accountOfMode(d, sale.paymentModeId);
  if (!accountId) return false;
  const amount = saleNet(d, sale);
  if (amount <= 0) return false;
  d.txns.push({
    id: uid(), at, kind: "income", amount, accountId, categoryId: MC.sales,
    note: `Sale #${sale.no} · ${sale.customerName}`, source: "sale", saleId: sale.id, by,
  });
  return true;
}

/** One refund (expense) row per return of a PAID sale. Unpaid sales move no money. */
export function postRefund(d: DB, ret: GoodsReturn, sale: Sale): boolean {
  if (sale.paymentStatus !== "paid") return false;
  if (d.txns.some((t) => t.source === "refund" && t.returnId === ret.id)) return false;
  const accountId = accountOfMode(d, ret.refundModeId) ?? accountOfMode(d, sale.paymentModeId);
  const amount = sum(ret.items);
  if (!accountId || amount <= 0) return false;
  d.txns.push({
    id: uid(), at: ret.at, kind: "expense", amount, accountId, categoryId: MC.refund,
    note: `Return #R${ret.no} · sale #${sale.no} · ${sale.customerName}`, source: "refund", returnId: ret.id, saleId: sale.id, by: ret.by,
  });
  return true;
}

/* ---------- balances ---------- */

export function accountBalance(d: DB, accountId: string): number {
  const a = d.accounts.find((x) => x.id === accountId);
  let b = a?.openingBalance ?? 0;
  for (const t of d.txns) {
    if (t.kind === "income" && t.accountId === accountId) b += t.amount;
    else if (t.kind === "expense" && t.accountId === accountId) b -= t.amount;
    else if (t.kind === "transfer") {
      if (t.accountId === accountId) b -= t.amount;
      if (t.toAccountId === accountId) b += t.amount;
    }
  }
  return b;
}

export const totalBalance = (d: DB) => d.accounts.filter((a) => a.active).reduce((s, a) => s + accountBalance(d, a.id), 0);

/* ---------- periods ---------- */

export type PeriodKind = "week" | "month" | "year";
const mondayOf = (t: number) => {
  const x = new Date(t);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

/** [start, end) of the week (Mon-Sun), month or year holding `anchor`. */
export function bounds(kind: PeriodKind, anchor: number): { start: number; end: number } {
  const a = new Date(anchor);
  if (kind === "week") {
    const s = mondayOf(anchor);
    return { start: s.getTime(), end: s.getTime() + 7 * DAY };
  }
  if (kind === "month") return { start: new Date(a.getFullYear(), a.getMonth(), 1).getTime(), end: new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime() };
  return { start: new Date(a.getFullYear(), 0, 1).getTime(), end: new Date(a.getFullYear() + 1, 0, 1).getTime() };
}

export function shiftPeriod(kind: PeriodKind, anchor: number, n: number): number {
  const a = new Date(anchor);
  if (kind === "week") return anchor + n * 7 * DAY;
  if (kind === "month") return new Date(a.getFullYear(), a.getMonth() + n, 1, 12).getTime();
  return new Date(a.getFullYear() + n, 0, 1, 12).getTime();
}

const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
export function periodLabel(kind: PeriodKind, anchor: number): string {
  if (kind === "month") return monthName.format(anchor);
  if (kind === "year") return String(new Date(anchor).getFullYear());
  const { start, end } = bounds("week", anchor);
  return `${dayMonth.format(start)} – ${dayMonth.format(end - DAY)}`;
}

export const inRange = (t: Txn, start: number, end: number) => t.at >= start && t.at < end;

export function summary(d: DB, start: number, end: number) {
  let income = 0;
  let expense = 0;
  for (const t of d.txns) {
    if (!inRange(t, start, end)) continue;
    if (t.kind === "income") income += t.amount;
    else if (t.kind === "expense") expense += t.amount;
  }
  return { income, expense, net: income - expense };
}

export function byCategory(d: DB, start: number, end: number, kind: "income" | "expense") {
  const m = new Map<string, number>();
  for (const t of d.txns) if (t.kind === kind && inRange(t, start, end)) m.set(t.categoryId ?? "", (m.get(t.categoryId ?? "") ?? 0) + t.amount);
  return [...m.entries()].map(([categoryId, amount]) => ({ categoryId, amount })).sort((a, b) => b.amount - a.amount);
}

export interface Bucket { key: string; label: string; income: number; expense: number; start: number; end: number }

/** Bars for the chart: 7 days for a week, each day of a month, 12 months for a year. */
export function buckets(d: DB, kind: PeriodKind, anchor: number): Bucket[] {
  const { start, end } = bounds(kind, anchor);
  const out: Bucket[] = [];
  if (kind === "year") {
    const y = new Date(start).getFullYear();
    for (let m = 0; m < 12; m++) {
      const s = new Date(y, m, 1).getTime();
      out.push({ key: `${y}-${m}`, label: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(s), income: 0, expense: 0, start: s, end: new Date(y, m + 1, 1).getTime() });
    }
  } else {
    const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
    for (let s = start; s < end; s += DAY) {
      const dd = new Date(s);
      out.push({ key: String(s), label: kind === "week" ? dayFmt.format(s) : String(dd.getDate()), income: 0, expense: 0, start: s, end: s + DAY });
    }
  }
  for (const t of d.txns) {
    if (t.kind === "transfer" || !inRange(t, start, end)) continue;
    const b = out.find((x) => t.at >= x.start && t.at < x.end);
    if (b) b[t.kind] += t.amount;
  }
  return out;
}

/* ---------- budgets ---------- */

export function budgetRows(d: DB, anchor: number) {
  const { start, end } = bounds("month", anchor);
  const spent = new Map(byCategory(d, start, end, "expense").map((x) => [x.categoryId, x.amount]));
  const totalSpent = [...spent.values()].reduce((a, b) => a + b, 0);
  const rows = d.moneyCategories
    .filter((c) => c.kind === "expense" && d.budgets[c.id] > 0)
    .map((c) => ({ id: c.id, name: c.name, budget: d.budgets[c.id], spent: spent.get(c.id) ?? 0 }));
  return { total: { budget: d.budgets.total ?? 0, spent: totalSpent }, rows };
}

/* ---------- recurring ---------- */

const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

export function advance(at: number, repeat: Repeat, anchorDay: number): number {
  const x = new Date(at);
  if (repeat === "weekly") return at + 7 * DAY;
  if (repeat === "monthly") {
    const y = x.getFullYear();
    const m = x.getMonth() + 1;
    return new Date(y, m, Math.min(anchorDay, daysIn(y, m)), x.getHours(), x.getMinutes()).getTime();
  }
  const y = x.getFullYear() + 1;
  return new Date(y, x.getMonth(), Math.min(anchorDay, daysIn(y, x.getMonth())), x.getHours(), x.getMinutes()).getTime();
}

const dayKey = (t: number) => {
  const x = new Date(t);
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
};

/** Post every recurring row that is due (at most once per due date). Returns how many were posted. */
export function runRecurring(d: DB, now: number): number {
  let made = 0;
  for (const r of d.recurring) {
    let guard = 0;
    while (r.active && r.nextAt <= now && (!r.endAt || r.nextAt <= r.endAt) && guard++ < 60) {
      const occurrence = `${r.id}:${dayKey(r.nextAt)}`;
      if (!d.txns.some((t) => t.occurrence === occurrence)) {
        d.txns.push({
          id: uid(), at: r.nextAt, kind: r.kind, amount: r.amount, accountId: r.accountId, toAccountId: r.toAccountId,
          categoryId: r.kind === "transfer" ? undefined : r.categoryId, note: r.note, source: "recurring", recurringId: r.id, occurrence, by: r.by,
        });
        made++;
      }
      r.nextAt = advance(r.nextAt, r.repeat, r.anchorDay);
    }
    if (r.endAt && r.nextAt > r.endAt) r.active = false;
  }
  return made;
}

/* ---------- demo data ---------- */

/** Sample expenses, a transfer, budgets and two repeats so the graphs have something to show. */
export function seedMoney(d: DB, now: number): void {
  const at = (monthsAgo: number, day: number) => new Date(new Date(now).getFullYear(), new Date(now).getMonth() - monthsAgo, day, 11).getTime();
  const add = (t: Omit<Txn, "id" | "by" | "source">) => d.txns.push({ id: uid(), by: "Priya (Accounts)", source: "manual", ...t });
  for (let k = 3; k >= 1; k--) {
    add({ at: at(k, 1), kind: "expense", amount: 25000, accountId: "acc-bank", categoryId: "mc-rent", note: "Shop rent" });
    add({ at: at(k, 2), kind: "expense", amount: 40000, accountId: "acc-bank", categoryId: "mc-salary", note: "Staff salary" });
    add({ at: at(k, 8), kind: "expense", amount: 3200 + k * 310, accountId: "acc-cash", categoryId: "mc-utilities", note: "Electricity and water" });
    add({ at: at(k, 12), kind: "expense", amount: 2400 + k * 220, accountId: "acc-cash", categoryId: "mc-transport", note: "Courier" });
    add({ at: at(k, 15), kind: "expense", amount: 6000, accountId: "acc-upi", categoryId: "mc-marketing", note: "Instagram ads" });
    add({ at: at(k, 18), kind: "expense", amount: 30000 + k * 4000, accountId: "acc-bank", categoryId: "mc-stock", note: "Stock from supplier" });
    add({ at: at(k, 20), kind: "transfer", amount: 15000, accountId: "acc-bank", toAccountId: "acc-cash", note: "Cash for the shop" });
  }
  const m0 = new Date(now);
  const thisMonth = new Date(m0.getFullYear(), m0.getMonth(), 1, 11).getTime();
  if (thisMonth <= now) {
    add({ at: thisMonth, kind: "expense", amount: 25000, accountId: "acc-bank", categoryId: "mc-rent", note: "Shop rent" });
    add({ at: thisMonth + DAY, kind: "expense", amount: 40000, accountId: "acc-bank", categoryId: "mc-salary", note: "Staff salary" });
  }
  d.budgets = { total: 100000, "mc-rent": 25000, "mc-transport": 5000, "mc-marketing": 8000, "mc-utilities": 4000 };
  const nextMonth = new Date(m0.getFullYear(), m0.getMonth() + 1, 1, 11).getTime();
  const rec = (r: Omit<Recurring, "id" | "by" | "anchorDay" | "active">) =>
    d.recurring.push({ id: uid(), by: "Priya (Accounts)", anchorDay: new Date(r.nextAt).getDate(), active: true, ...r });
  rec({ kind: "expense", amount: 25000, accountId: "acc-bank", categoryId: "mc-rent", note: "Shop rent", repeat: "monthly", nextAt: nextMonth });
  rec({ kind: "expense", amount: 40000, accountId: "acc-bank", categoryId: "mc-salary", note: "Staff salary", repeat: "monthly", nextAt: nextMonth + DAY });
}
