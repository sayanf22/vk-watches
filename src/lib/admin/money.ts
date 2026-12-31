/**
 * Money Manager logic: pure functions over the synced data, plus the recurring date
 * maths the Worker uses too (src/server/actions/money.ts).
 *
 * Rules that keep the books correct (enforced on the server, see sales.ts / money.ts there):
 *  - An account balance is never stored. It is always opening balance + every
 *    transaction that touches the account, so it can't drift.
 *  - A paid sale posts exactly one income row (unique index on saleId). A refund posts
 *    exactly one expense row (unique index on returnId).
 *  - A sale that is Not Paid posts nothing. When it is marked paid, it posts the
 *    amount still due (sale total minus anything already returned).
 *  - Rows posted by Sales / Returns are locked in Money Manager. They are changed
 *    from Sales / Returns, never edited here.
 *  - A recurring transaction posts at most once per due date (occurrence key).
 *
 * Type-only imports from ./model keep this file free of React and of a runtime import cycle.
 */
import type { DB, Recurring, Repeat, Sale, Txn } from "./model";

const DAY = 86_400_000;
/** India time is UTC+05:30 all year (no daylight saving). */
const IST = 19_800_000;

/** System money categories posted by Sales and Returns. */
export const MC = { sales: "mc-sales", refund: "mc-refunds", otherIn: "mc-other-income" } as const;

export const ACCOUNT_GROUP_LABEL = { cash: "Cash", bank: "Bank", wallet: "Wallet / UPI", card: "Card" } as const;

const sum = (items: { qty: number; rate: number }[]) => items.reduce((a, i) => a + i.qty * i.rate, 0);
export const saleTotal = (s: Pick<Sale, "items">) => sum(s.items);
/** Returned value per sale id, built once per synced returns list (each sync makes a new array). */
const returnedBySale = new WeakMap<DB["returns"], Map<string, number>>();
export function returnedValue(d: DB, saleId: string): number {
  let by = returnedBySale.get(d.returns);
  if (!by) {
    by = new Map();
    for (const r of d.returns) by.set(r.saleId, (by.get(r.saleId) ?? 0) + sum(r.items));
    returnedBySale.set(d.returns, by);
  }
  return by.get(saleId) ?? 0;
}
/** What the customer really owes / paid for this sale after returns. */
export const saleNet = (d: DB, s: Sale) => Math.max(0, saleTotal(s) - returnedValue(d, s.id));

export const accountOfMode = (d: DB, modeId: string | null | undefined): string | null =>
  (modeId && d.paymentModes.find((m) => m.id === modeId)?.accountId) || null;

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

/* ---------- recurring (India time, same result in the browser and the Worker) ---------- */

/** Days in month m (0-11, may overflow into the next year) of year y. */
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Next due time after `at`. Months and years keep the India-time clock time and the anchor day (31st -> 30th/28th, then back). */
export function advance(at: number, repeat: Repeat, anchorDay: number): number {
  if (repeat === "weekly") return at + 7 * DAY;
  const x = new Date(at + IST);
  const y = repeat === "monthly" ? x.getUTCFullYear() : x.getUTCFullYear() + 1;
  const m = repeat === "monthly" ? x.getUTCMonth() + 1 : x.getUTCMonth();
  return Date.UTC(y, m, Math.min(anchorDay, daysIn(y, m)), x.getUTCHours(), x.getUTCMinutes()) - IST;
}

/** India-time calendar day of t, e.g. "2026-12-1". Part of the occurrence key. */
export const dayKey = (t: number) => {
  const x = new Date(t + IST);
  return `${x.getUTCFullYear()}-${x.getUTCMonth() + 1}-${x.getUTCDate()}`;
};

/**
 * Occurrences of a repeating entry that are due by `now` (at most `guard` per call),
 * and where the entry stands afterwards. The key `${id}:${dayKey}` is unique in txns,
 * so posting the same occurrence twice is impossible.
 */
export function dueDates(
  r: Pick<Recurring, "id" | "repeat" | "nextAt" | "anchorDay" | "endAt" | "active">,
  now: number,
  guard = 60,
): { posts: { at: number; occurrence: string }[]; nextAt: number; active: boolean } {
  const posts: { at: number; occurrence: string }[] = [];
  let nextAt = r.nextAt;
  let active = r.active;
  while (active && nextAt <= now && (!r.endAt || nextAt <= r.endAt) && posts.length < guard) {
    posts.push({ at: nextAt, occurrence: `${r.id}:${dayKey(nextAt)}` });
    nextAt = advance(nextAt, r.repeat, r.anchorDay);
  }
  if (r.endAt && nextAt > r.endAt) active = false;
  return { posts, nextAt, active };
}
