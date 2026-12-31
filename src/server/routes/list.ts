/**
 * "My list" for the signed-in customer, saved per customer (one mobile = one customer):
 *   GET  /api/list -> {items: [{productId, qty, addedAt}]}  (only watches still shown in the catalogue)
 *   POST /api/list {op: add|remove|qty|clear|replace, ...} -> {ok: true}
 * Only the customer of this request's live session is read or written. Product ids must be
 * visible products (checked inside the INSERT). At most 30 lines of watches still shown (lines of
 * hidden watches don't count, the browser never sees them); qty is empty or 1..999.
 * Changes and replacements are counted per IP (LOCKS.list, LOCKS.listReplace in ../limits.ts).
 * One D1 batch per call. Not part of the panel sync (no ver, no audit row per tap).
 */
import type { Env } from "../cf";
import { ApiError, clientKey, json, readJson } from "../http";
import { check, COUNT_SQL, countParams, LOCKS, rate } from "../limits";
import { endedWhy, getCustomer, isLive } from "../session";
import { arrayOf, id, int, oneOf } from "../validate";

/** Same as MAX_LIST in src/lib/list.ts, the browser's cap. */
const MAX_LINES = 30;
const OPS = ["add", "remove", "qty", "clear", "replace"] as const;

async function customerOf(env: Env, req: Request) {
  const s = await getCustomer(env, req);
  if (!s || !isLive(s) || !s.customer_id) throw new ApiError(401, "Your visit has ended.", { ended: endedWhy(s) });
  return { sessionId: s.id, customerId: s.customer_id };
}

const qtyOf = (v: unknown) => (v === null || v === undefined ? null : int(v, "Quantity", 1, 999));

async function getList(req: Request, env: Env): Promise<Response> {
  const c = await customerOf(env, req);
  const { results } = await env.DB.prepare(
    `SELECT l.product_id AS productId, l.qty, l.added_at AS addedAt FROM customer_lists l
     JOIN products p ON p.id = l.product_id
     WHERE l.customer_id = ?1 AND p.hidden = 0 ORDER BY l.added_at LIMIT ${MAX_LINES}`,
  )
    .bind(c.customerId)
    .all();
  return json({ items: results });
}

async function postList(req: Request, env: Env): Promise<Response> {
  const c = await customerOf(env, req);
  if (!(await rate(env.LIST_LIMIT, `list:${c.sessionId}`))) throw new ApiError(429, "Too many changes. Wait a moment.", { retryInSeconds: 60 });
  const body = await readJson(req, 16_384);
  const op = oneOf(body.op, "Change", OPS);
  const now = Date.now();
  const db = env.DB;
  // A listed watch is always updated; a new line needs room among the watches still shown.
  // The plain count comes first so the join only runs once 30 lines are stored.
  const insert = (productId: string, qty: number | null, at: number) =>
    db
      .prepare(
        `INSERT INTO customer_lists (customer_id, product_id, qty, added_at)
         SELECT ?1, p.id, ?3, ?4 FROM products p
         WHERE p.id = ?2 AND p.hidden = 0 AND (
           (SELECT COUNT(*) FROM customer_lists WHERE customer_id = ?1) < ${MAX_LINES}
           OR EXISTS (SELECT 1 FROM customer_lists WHERE customer_id = ?1 AND product_id = ?2)
           OR (SELECT COUNT(*) FROM customer_lists l JOIN products q ON q.id = l.product_id
               WHERE l.customer_id = ?1 AND q.hidden = 0) < ${MAX_LINES})
         ON CONFLICT (customer_id, product_id) DO UPDATE SET qty = COALESCE(excluded.qty, customer_lists.qty)`,
      )
      .bind(c.customerId, productId, qty, at);

  const stmts = [];
  if (op === "add") stmts.push(insert(id(body.productId, "Watch"), qtyOf(body.qty), now));
  else if (op === "remove") {
    stmts.push(db.prepare("DELETE FROM customer_lists WHERE customer_id = ?1 AND product_id = ?2").bind(c.customerId, id(body.productId, "Watch")));
  } else if (op === "qty") {
    stmts.push(
      db.prepare("UPDATE customer_lists SET qty = ?3 WHERE customer_id = ?1 AND product_id = ?2").bind(c.customerId, id(body.productId, "Watch"), qtyOf(body.qty)),
    );
  } else {
    stmts.push(db.prepare("DELETE FROM customer_lists WHERE customer_id = ?1").bind(c.customerId));
    if (op === "replace") {
      const items = arrayOf(body.items, "List", MAX_LINES, (x) => {
        const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
        return { productId: id(o.productId, "Watch"), qty: qtyOf(o.qty) };
      });
      // added_at keeps the order of the list.
      items.forEach((it, i) => stmts.push(insert(it.productId, it.qty, now + i)));
    }
  }

  // Every change counts against this IP; a replacement counts against both limits.
  const ip = clientKey(req);
  const counted = [{ key: `list:${ip}`, rule: LOCKS.list }, ...(op === "replace" ? [{ key: `list-replace:${ip}`, rule: LOCKS.listReplace }] : [])];
  const locked = await check(db, counted.map((x) => x.key), now);
  if (locked) throw new ApiError(429, "Too many changes. Wait a moment.", { retryInSeconds: locked });
  for (const x of counted) stmts.push(db.prepare(COUNT_SQL).bind(...countParams(x.key, x.rule, now)));
  await db.batch(stmts);
  return json({ ok: true });
}

export const listRoutes = {
  "GET /api/list": getList,
  "POST /api/list": postList,
};
