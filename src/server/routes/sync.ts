/**
 * GET /api/admin/sync?seq=N&c=<base64url JSON {key: [ver, id]}>
 *
 * Incremental copy of the tables the signed-in role may read.
 *  - seq given and equal to meta seq: {same: true, seq} after reading one row.
 *  - otherwise two batches. First: meta counters + how many rows each table has after its cursor
 *      WHERE (ver, id) > (?a, ?b)     (same as ver > ?a OR (ver = ?a AND id > ?b), index seek)
 *    (tombstones of readable tables included), as ONE query over a UNION ALL of every table in
 *    order (nested, see nestUnion) with an outer LIMIT PAGE + 1, so the database stops reading
 *    once a page is full (one count per table would read up to PAGE + 1 rows from each).
 *    PAGE rows are shared across the tables in order.
 *    Second: ORDER BY ver, id LIMIT <share> for each table that got a share.
 *    Response {seq, rows: {key: row[]}, cursors, more, counters}; more is true when a table
 *    has rows left. The client keeps calling with the new cursors (and no seq) while more is true.
 *
 * Table config (TABLES below):
 *  - key:   client key (same names as SQL_TABLE in src/lib/admin/db.ts)
 *  - table: SQL table
 *  - cols:  column list with camelCase aliases. JSON columns stay text and 0/1 stay numbers;
 *           the browser parses them. Never list token_hash or pass_hash here.
 *           Every list has `ver` (for cursors) and `rowid AS ord` (insertion order for lists).
 *  - roles: who may read it. Tables a role can't read are left out of the answer.
 *  - where: extra filter per role (constant SQL), e.g. accounts only see customer sessions.
 * All SQL here is built from these constants; values are bound.
 */
import type { Env } from "../cf";
import { ApiError, json } from "../http";
import { getAdmin, type AdminRole } from "../session";

const ALL: AdminRole[] = ["super", "staff", "accounts"];
const BOOKS: AdminRole[] = ["super", "accounts"];
/** Rows per answer across all tables, so each answer stays small on the 10 ms CPU budget. */
const PAGE = 700;

interface TableDef {
  key: string;
  table: string;
  cols: string;
  roles: AdminRole[];
  where?: Partial<Record<AdminRole, string>>;
}

const TABLES: TableDef[] = [
  { key: "settings", table: "settings", cols: "id, v", roles: ALL },
  { key: "codes", table: "access_codes", cols: "id, code", roles: ["super"] },
  {
    key: "team",
    table: "users",
    cols:
      "id, name, login, role, active, created_at AS createdAt, last_login_at AS lastLoginAt, " +
      "invited_at AS invitedAt, invite_used_at AS inviteUsedAt",
    roles: ["super"],
    where: { super: "role <> 'super'" },
  },
  {
    key: "sessions",
    table: "sessions",
    cols:
      "id, kind, name, mobile, user_id AS memberId, customer_id AS customerId, customer_type AS customerType, " +
      "started_at AS startedAt, expires_at AS expiresAt, ended_at AS endedAt, end_reason AS endReason",
    roles: BOOKS,
    where: { accounts: "kind = 'customer'" },
  },
  { key: "warehouses", table: "warehouses", cols: "id, name, place, created_at AS createdAt", roles: ALL },
  { key: "categories", table: "categories", cols: "id, name", roles: ALL },
  { key: "brands", table: "brands", cols: "id, name", roles: ALL },
  { key: "paymentModes", table: "payment_modes", cols: "id, name, active, account_id AS accountId", roles: BOOKS },
  {
    key: "products",
    table: "products",
    cols:
      "id, code, name, brand_id AS brandId, category_ids AS categoryIds, price_wholesale AS pw, price_reseller AS pr, " +
      "price_regular AS pg, photos, specs, hidden, created_at AS createdAt",
    roles: ALL,
  },
  { key: "stock", table: "stock", cols: "id, product_id AS productId, warehouse_id AS warehouseId, qty", roles: ALL },
  {
    key: "moves",
    table: "stock_moves",
    cols: "id, at, product_id AS productId, warehouse_id AS warehouseId, qty, reason, by_line AS by, note",
    roles: ["super", "staff"],
  },
  {
    key: "customers",
    table: "customers",
    cols:
      "id, name, mobile, type, kind, business_name AS businessName, notes, created_at AS createdAt, " +
      "last_seen_at AS lastSeenAt, visits, source",
    roles: BOOKS,
  },
  {
    key: "sales",
    table: "sales",
    cols:
      "id, no, at, customer_id AS customerId, customer_name AS customerName, mobile, customer_type AS customerType, items, " +
      "payment_status AS paymentStatus, payment_mode_id AS paymentModeId, paid_at AS paidAt, note, by_line AS by",
    roles: BOOKS,
  },
  {
    key: "returns",
    table: "returns",
    cols: "id, no, at, sale_id AS saleId, items, reason, refund_mode_id AS refundModeId, by_line AS by",
    roles: BOOKS,
  },
  {
    key: "accounts",
    table: "accounts",
    cols: 'id, name, grp AS "group", opening_balance AS openingBalance, active, created_at AS createdAt',
    roles: BOOKS,
  },
  { key: "moneyCategories", table: "money_categories", cols: "id, kind, name, system", roles: BOOKS },
  {
    key: "txns",
    table: "txns",
    cols:
      "id, at, kind, amount, account_id AS accountId, to_account_id AS toAccountId, category_id AS categoryId, note, source, " +
      "sale_id AS saleId, return_id AS returnId, recurring_id AS recurringId, occurrence, by_line AS by",
    roles: BOOKS,
  },
  {
    key: "recurring",
    table: "recurring",
    cols:
      "id, kind, amount, account_id AS accountId, to_account_id AS toAccountId, category_id AS categoryId, note, repeat, " +
      "next_at AS nextAt, anchor_day AS anchorDay, end_at AS endAt, active, by_line AS by",
    roles: BOOKS,
  },
  { key: "budgets", table: "budgets", cols: "id, amount", roles: BOOKS },
];

type Cursor = [number, string];

/** Reads ?c= safely. Anything odd counts as "start from the beginning". */
function readCursors(raw: string | null): Record<string, Cursor> {
  const out: Record<string, Cursor> = {};
  if (!raw || raw.length > 8000) return out;
  let data: unknown;
  try {
    data = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return out;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return out;
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && typeof v[1] === "string" && v[1].length <= 100) {
      out[k] = [v[0] as number, v[1]];
    }
  }
  return out;
}

/**
 * UNION ALL of the terms, in order. D1 allows at most 5 terms in one compound SELECT
 * ("too many terms in compound SELECT"), so after 4 terms the rest go into a subquery.
 */
function nestUnion(terms: string[]): string {
  if (terms.length <= 5) return terms.join(" UNION ALL ");
  return [...terms.slice(0, 4), `SELECT k FROM (${nestUnion(terms.slice(4))})`].join(" UNION ALL ");
}

async function sync(req: Request, env: Env): Promise<Response> {
  const admin = await getAdmin(env, req);
  if (!admin) throw new ApiError(401, "Please sign in.");
  const url = new URL(req.url);
  const seqParam = url.searchParams.get("seq");
  const known = seqParam !== null && /^\d{1,15}$/.test(seqParam) ? Number(seqParam) : null;

  if (known !== null) {
    const m = await env.DB.prepare("SELECT v FROM meta WHERE k = 'seq'").first<{ v: number }>();
    if (m && m.v === known) return json({ same: true, seq: m.v });
  }

  const cursors = readCursors(url.searchParams.get("c"));
  const readable = TABLES.filter((t) => t.roles.includes(admin.role));
  const tombTables = readable.map((t) => `'${t.table}'`).join(", ");
  // One source per table plus the tombstones: FROM ... WHERE (after the cursor, bound as ?a / ?b),
  // and the columns. `(ver, id) > (?a, ?b)` is the same test as `ver > ?a OR (ver = ?a AND id > ?b)`,
  // written as a row value so SQLite seeks straight to the cursor in the (ver, id) index instead of
  // reading every row with the cursor's ver first.
  const sources = [
    ...readable.map((t) => {
      const extra = t.where?.[admin.role];
      return {
        key: t.key,
        from: (a: string, b: string) => `${t.table} WHERE (ver, id) > (${a}, ${b})${extra ? ` AND ${extra}` : ""}`,
        cols: `${t.cols}, rowid AS ord, ver`,
      };
    }),
    {
      key: "tombstones",
      from: (a: string, b: string) => `tombstones WHERE (ver, id) > (${a}, ${b}) AND tbl IN (${tombTables})`,
      cols: "id, tbl, row_id AS rowId, ver",
    },
  ];
  const after = (key: string) => cursors[key] ?? [-1, ""];

  // Round 1: meta counters, and which tables have rows waiting: ONE statement over all tables in
  // order that stops after PAGE + 1 rows in total (source i binds ?(2i+1) and ?(2i+2)). It returns
  // one small row (the source index) per waiting row; counting them here instead of with GROUP BY
  // keeps SQLite from reading every row a second time from a temporary table.
  const union = nestUnion(sources.map((s, i) => `SELECT ${i} AS k FROM ${s.from(`?${2 * i + 1}`, `?${2 * i + 2}`)}`));
  const counted = await env.DB.batch([
    env.DB.prepare("SELECT k, v FROM meta WHERE k IN ('seq', 'sale_no', 'return_no', 'product_no')"),
    env.DB.prepare(`SELECT k FROM (${union}) LIMIT ${PAGE + 1}`).bind(...sources.flatMap((s) => after(s.key))),
  ]);
  const meta = Object.fromEntries((counted[0].results as { k: string; v: number }[]).map((r) => [r.k, r.v]));
  const waiting = new Map<number, number>();
  for (const r of counted[1].results as { k: number }[]) waiting.set(Number(r.k), (waiting.get(Number(r.k)) ?? 0) + 1);

  // Share PAGE rows across the tables in order; whatever doesn't fit comes on the next page.
  let left = PAGE;
  let more = false;
  const take = sources.map((s, i) => {
    const n = waiting.get(i) ?? 0;
    const t = Math.min(n, left);
    left -= t;
    if (t < n) more = true;
    return t;
  });

  // Round 2: only the rows that fit.
  const picked = sources.map((s, i) => ({ s, n: take[i] })).filter((x) => x.n > 0);
  const results = picked.length
    ? await env.DB.batch(
        picked.map(({ s, n }) => env.DB.prepare(`SELECT ${s.cols} FROM ${s.from("?1", "?2")} ORDER BY ver, id LIMIT ${n}`).bind(...after(s.key))),
      )
    : [];
  const rows: Record<string, Record<string, unknown>[]> = Object.fromEntries(sources.map((s) => [s.key, []]));
  const next: Record<string, Cursor> = {};
  picked.forEach(({ s }, i) => {
    const list = results[i].results as Record<string, unknown>[];
    rows[s.key] = list;
    const last = list[list.length - 1];
    if (last) next[s.key] = [Number(last.ver), String(last.id)];
  });

  return json({
    seq: meta.seq ?? 0,
    rows,
    cursors: next,
    more,
    counters: { sale: meta.sale_no ?? 0, ret: meta.return_no ?? 0, product: meta.product_no ?? 0 },
  });
}

export const syncRoutes = {
  "GET /api/admin/sync": sync,
};
