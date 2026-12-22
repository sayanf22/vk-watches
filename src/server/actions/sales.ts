/**
 * Sales and goods returns (Super Admin, Accounts). Each one is a single D1 batch, so stock,
 * the sale/return row, stock moves and the money entry are written together or not at all.
 *
 *  sale.create      client UUID id (a retry finds the row and answers with the same no),
 *                   takes units from the warehouses holding the most first (allocate()),
 *                   one income entry when Paid. stock_nonneg aborts the batch if stock ran out.
 *  sale.markPaid    flips Not paid -> Paid once; the income entry is the sale total minus
 *                   returns, worked out inside the batch. txns_sale_once stops a second one.
 *  return.create    client UUID id, at most what was sold minus earlier returns per watch,
 *                   stock goes back into the chosen warehouse, a refund expense only when the
 *                   sale is Paid (checked inside the batch, so it matches mark-as-paid).
 *
 * abortIf() adds an INSERT that breaks the stock_nonneg CHECK when a condition holds, which
 * rolls back the whole batch (D1 batches are atomic). It guards races the pre-read can't see.
 */
import { allocate } from "../../lib/admin/model";
import { MC } from "../../lib/admin/money";
import type { D1Database } from "../cf";
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { arrayOf, id, int, oneOf, str, uuid } from "../validate";
import { actorOf, BOOKS, type Action, type ActionCtx } from "./types";

const TYPES = ["wholesale", "reseller", "regular"] as const;
const PRICE_COL = { wholesale: "price_wholesale", reseller: "price_reseller", regular: "price_regular" } as const;
const NO_ACCOUNT = "This payment mode has no account. Set it in Payment modes.";
const SALE_NO = "(SELECT v FROM meta WHERE k = 'sale_no')";
const RETURN_NO = "(SELECT v FROM meta WHERE k = 'return_no')";
/** Money value of an items JSON column: SUM(qty * rate). */
const ITEMS_VALUE = (table: string) =>
  `COALESCE((SELECT SUM(json_extract(j.value, '$.qty') * json_extract(j.value, '$.rate')) FROM json_each(${table}.items) AS j), 0)`;

const marks = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `?${i + from}`).join(", ");

/** Rolls back the batch when `cond` (SQL) is true. Shows up as a stock_nonneg error. */
function abortIf(tx: Tx, cond: string, ...params: unknown[]): number {
  return tx.add(`INSERT INTO stock (id, product_id, warehouse_id, qty) SELECT '!abort', '', '', -1 WHERE ${cond}`, ...params);
}

const isNonneg = (e: unknown) => e instanceof ApiError && e.status === 409 && e.message === "Not enough stock for that.";
const isDupId = (e: unknown, table: string) => e instanceof ApiError && e.status === 409 && e.extra?.table === table && e.extra?.column === "id";

interface Mode { id: string; active: number; account_id: string | null }

/** A payment mode a sale can be paid with: exists, on, and linked to an account. */
function checkMode(m: Mode | undefined, allowOff = false): Mode {
  if (!m) throw new ApiError(400, "That payment mode was deleted. Pick another one.");
  if (!m.active && !allowOff) throw new ApiError(400, "That payment mode is turned off. Pick another one.");
  if (!m.account_id) throw new ApiError(400, NO_ACCOUNT);
  return m;
}

const modeStmt = (db: D1Database, modeId: string) =>
  db.prepare("SELECT p.id, p.active, a.id AS account_id FROM payment_modes p LEFT JOIN accounts a ON a.id = p.account_id WHERE p.id = ?1").bind(modeId);

async function numberOf(c: ActionCtx, table: "sales" | "returns", rowId: string): Promise<number | null> {
  const row = await c.env.DB.prepare(`SELECT no FROM ${table} WHERE id = ?1`).bind(rowId).first<{ no: number }>();
  return row ? row.no : null;
}

/* ---------- sale.create ---------- */

interface ProductRow { id: string; name: string; price: number }

const createSale: Action = {
  roles: BOOKS,
  async run(c, input) {
    const saleId = uuid(input.id, "Sale");
    const done = await numberOf(c, "sales", saleId);
    if (done !== null) return { ok: true, id: saleId, no: done };

    const customerId = id(input.customerId, "Customer");
    const customerType = oneOf(input.customerType, "Price list", TYPES);
    const raw = arrayOf(input.lines, "Watches", 50, (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new ApiError(400, "A watch line is not valid.");
      const l = v as Record<string, unknown>;
      return {
        productId: id(l.productId, "Watch"),
        qty: int(l.qty, "Quantity", 1, 10_000),
        rate: l.rate === undefined || l.rate === null ? null : int(l.rate, "Rate", 1, 10_000_000),
      };
    });
    if (!raw.length) throw new ApiError(400, "Add at least one watch.");
    // One line per watch (the cart never repeats one, but a hand-made request might).
    const lines = new Map<string, { qty: number; rate: number | null }>();
    for (const l of raw) {
      const had = lines.get(l.productId);
      lines.set(l.productId, had ? { qty: had.qty + l.qty, rate: had.rate ?? l.rate } : { qty: l.qty, rate: l.rate });
    }
    const status = oneOf(input.status, "Payment status", ["paid", "unpaid"] as const);
    const modeId = status === "paid" ? id(input.paymentModeId, "Payment mode") : null;
    const note = input.note === undefined || input.note === null ? "" : str(input.note, "Note", 0, 300);

    const db = c.env.DB;
    const ids = [...lines.keys()];
    const reads = [
      db.prepare("SELECT id, name, mobile FROM customers WHERE id = ?1").bind(customerId),
      db.prepare(`SELECT id, name, ${PRICE_COL[customerType]} AS price FROM products WHERE id IN (${marks(ids.length)})`).bind(...ids),
      db.prepare(`SELECT product_id AS productId, warehouse_id AS wh, qty FROM stock WHERE product_id IN (${marks(ids.length)})`).bind(...ids),
    ];
    if (modeId) reads.push(modeStmt(db, modeId));
    const [cust, prods, stock, mode] = await db.batch(reads);
    const customer = cust.results[0] as { id: string; name: string; mobile: string } | undefined;
    if (!customer) throw new ApiError(400, "That customer was deleted. Pick the customer again.");
    if (modeId) checkMode(mode.results[0] as unknown as Mode | undefined);
    const products = new Map((prods.results as unknown as ProductRow[]).map((p) => [p.id, p]));
    const held = new Map<string, Record<string, number>>();
    for (const s of stock.results as { productId: string; wh: string; qty: number }[]) {
      held.set(s.productId, { ...held.get(s.productId), [s.wh]: s.qty });
    }

    const items: { productId: string; warehouseId: string; qty: number; rate: number }[] = [];
    for (const [productId, l] of lines) {
      const p = products.get(productId);
      if (!p) throw new ApiError(409, "A watch in this sale was deleted. Remove it and try again.");
      const parts = allocate({ stock: held.get(productId) ?? {} }, l.qty);
      if (!parts) throw new ApiError(409, `${p.name} doesn't have enough stock now. Check the quantities.`);
      for (const part of parts) items.push({ productId, warehouseId: part.warehouseId, qty: part.qty, rate: l.rate ?? p.price });
    }
    const total = items.reduce((a, i) => a + i.qty * i.rate, 0);

    const tx = new Tx(db).bump({ catalogue: true });
    tx.add("UPDATE meta SET v = v + 1 WHERE k = 'sale_no'");
    tx.add(
      `INSERT INTO sales (id, no, at, customer_id, customer_name, mobile, customer_type, items, payment_status, payment_mode_id, paid_at, note, by_line, ver)
       VALUES (?1, ${SALE_NO}, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ${VER})`,
      saleId, c.now, customer.id, customer.name, customer.mobile, customerType, JSON.stringify(items),
      status, modeId, status === "paid" ? c.now : null, note, c.byLine,
    );
    for (const i of items) {
      // The row must still exist (a deleted product takes its stock rows with it) and must not go below 0.
      abortIf(tx, "NOT EXISTS (SELECT 1 FROM stock WHERE id = ?1)", `${i.productId}|${i.warehouseId}`);
      tx.add(`UPDATE stock SET qty = qty - ?1, ver = ${VER} WHERE product_id = ?2 AND warehouse_id = ?3`, i.qty, i.productId, i.warehouseId);
      tx.add(
        `INSERT INTO stock_moves (id, at, product_id, warehouse_id, qty, reason, by_line, note, ver)
         VALUES (?1, ?2, ?3, ?4, ?5, 'sale', ?6, 'Sale #' || ${SALE_NO}, ${VER})`,
        crypto.randomUUID(), c.now, i.productId, i.warehouseId, -i.qty, c.byLine,
      );
    }
    if (modeId) {
      tx.add(
        `INSERT INTO txns (id, at, kind, amount, account_id, category_id, note, source, sale_id, by_line, ver)
         VALUES (?1, ?2, 'income', ?3, (SELECT account_id FROM payment_modes WHERE id = ?4), ?5, 'Sale #' || ${SALE_NO} || ' · ' || ?6, 'sale', ?7, ?8, ${VER})`,
        crypto.randomUUID(), c.now, total, modeId, MC.sales, customer.name, saleId, c.byLine,
      );
    }
    tx.audit(actorOf(c), "sale.create", saleId, { customerId, status, modeId, total, items: items.length }, c.ip);
    const noAt = tx.add("SELECT no FROM sales WHERE id = ?1", saleId);

    try {
      const res = await tx.run();
      return { ok: true, id: saleId, no: (res[noAt].results[0] as { no: number }).no };
    } catch (e) {
      if (isDupId(e, "sales")) {
        const no = await numberOf(c, "sales", saleId);
        if (no !== null) return { ok: true, id: saleId, no };
      }
      if (isNonneg(e)) throw new ApiError(409, "A watch doesn't have enough stock now. Check the quantities.");
      throw e;
    }
  },
};

/* ---------- sale.markPaid ---------- */

const markPaid: Action = {
  roles: BOOKS,
  async run(c, input) {
    const saleId = id(input.saleId, "Sale");
    const modeId = id(input.paymentModeId, "Payment mode");
    const db = c.env.DB;
    const [sale, mode] = await db.batch([db.prepare("SELECT id, no, payment_status AS status FROM sales WHERE id = ?1").bind(saleId), modeStmt(db, modeId)]);
    const s = sale.results[0] as { id: string; no: number; status: string } | undefined;
    if (!s) throw new ApiError(404, "This sale was deleted.");
    if (s.status === "paid") throw new ApiError(409, "Already paid");
    checkMode(mode.results[0] as unknown as Mode | undefined);

    const tx = new Tx(db).bump();
    const upd = tx.add(
      `UPDATE sales SET payment_status = 'paid', payment_mode_id = ?1, paid_at = ?2, ver = ${VER} WHERE id = ?3 AND payment_status = 'unpaid'`,
      modeId, c.now, saleId,
    );
    // Amount = sale total minus everything returned so far, read inside the batch.
    const ins = tx.add(
      `INSERT INTO txns (id, at, kind, amount, account_id, category_id, note, source, sale_id, by_line, ver)
       SELECT ?1, ?2, 'income', n.amount, (SELECT account_id FROM payment_modes WHERE id = ?3), ?4, 'Sale #' || s.no || ' · ' || s.customer_name, 'sale', s.id, ?5, ${VER}
       FROM sales AS s, (SELECT ${ITEMS_VALUE("sales")} - COALESCE((SELECT SUM(${ITEMS_VALUE("returns")}) FROM returns WHERE returns.sale_id = ?6), 0) AS amount
                         FROM sales WHERE sales.id = ?6) AS n
       WHERE s.id = ?6 AND s.payment_status = 'paid' AND s.paid_at = ?2 AND n.amount > 0`,
      crypto.randomUUID(), c.now, modeId, MC.sales, c.byLine, saleId,
    );
    tx.audit(actorOf(c), "sale.markPaid", saleId, { modeId }, c.ip);
    const res = await tx.run();
    if (!res[upd].meta.changes) throw new ApiError(409, "Already paid");
    return { ok: true, no: s.no, posted: !!res[ins].meta.changes };
  },
};

/* ---------- return.create ---------- */

interface SaleRow { id: string; no: number; items: string; status: string; modeId: string | null }

const createReturn: Action = {
  roles: BOOKS,
  async run(c, input) {
    const retId = uuid(input.id, "Return");
    const done = await numberOf(c, "returns", retId);
    if (done !== null) return { ok: true, id: retId, no: done };

    const saleId = id(input.saleId, "Sale");
    const lines = arrayOf(input.lines, "Watches", 50, (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new ApiError(400, "A watch line is not valid.");
      const l = v as Record<string, unknown>;
      return { productId: id(l.productId, "Watch"), warehouseId: id(l.warehouseId, "Warehouse"), qty: int(l.qty, "Units back", 1, 10_000) };
    });
    if (!lines.length) throw new ApiError(400, "Pick at least one watch that came back.");
    const reason = input.reason === undefined || input.reason === null ? "" : str(input.reason, "Reason", 0, 200);
    const refundModeId = input.refundModeId === undefined || input.refundModeId === null || input.refundModeId === "" ? null : id(input.refundModeId, "Refunded by");

    const db = c.env.DB;
    const pids = [...new Set(lines.map((l) => l.productId))];
    const whs = [...new Set(lines.map((l) => l.warehouseId))];
    const reads = [
      db.prepare("SELECT id, no, items, payment_status AS status, payment_mode_id AS modeId FROM sales WHERE id = ?1").bind(saleId),
      db.prepare("SELECT items FROM returns WHERE sale_id = ?1").bind(saleId),
      db.prepare(`SELECT id, name FROM products WHERE id IN (${marks(pids.length)})`).bind(...pids),
      db.prepare(`SELECT COUNT(*) AS n FROM warehouses WHERE id IN (${marks(whs.length)})`).bind(...whs),
    ];
    if (refundModeId) reads.push(modeStmt(db, refundModeId));
    const [saleRes, earlier, prods, whCount, mode] = await db.batch(reads);
    const sale = saleRes.results[0] as unknown as SaleRow | undefined;
    if (!sale) throw new ApiError(404, "This sale was deleted.");
    if ((whCount.results[0] as { n: number }).n !== whs.length) throw new ApiError(400, "That warehouse was deleted. Pick another one.");
    const paid = sale.status === "paid";
    if (paid && !refundModeId) throw new ApiError(400, "Pick how you refunded.");
    if (refundModeId) checkMode(mode.results[0] as unknown as Mode | undefined, refundModeId === sale.modeId);
    const names = new Map((prods.results as { id: string; name: string }[]).map((p) => [p.id, p.name]));

    type Item = { productId: string; warehouseId: string; qty: number; rate: number };
    const sold = new Map<string, { qty: number; rate: number }>();
    for (const i of JSON.parse(sale.items) as Item[]) {
      const had = sold.get(i.productId);
      sold.set(i.productId, { qty: (had?.qty ?? 0) + i.qty, rate: had?.rate ?? i.rate });
    }
    const back = new Map<string, number>();
    for (const r of earlier.results as { items: string }[]) {
      for (const i of JSON.parse(r.items) as Item[]) back.set(i.productId, (back.get(i.productId) ?? 0) + i.qty);
    }
    const asked = new Map<string, number>();
    for (const l of lines) asked.set(l.productId, (asked.get(l.productId) ?? 0) + l.qty);
    for (const [productId, qty] of asked) {
      const s = sold.get(productId);
      if (!s) throw new ApiError(400, "That watch is not in this sale.");
      const left = s.qty - (back.get(productId) ?? 0);
      if (qty > left) throw new ApiError(409, `Only ${left} of ${names.get(productId) ?? "that watch"} can still be returned.`);
    }
    const items: Item[] = lines.map((l) => ({ ...l, rate: sold.get(l.productId)!.rate }));

    const tx = new Tx(db).bump({ catalogue: true });
    tx.add("UPDATE meta SET v = v + 1 WHERE k = 'return_no'");
    // refund_mode_id: the refund mode (or the sale's own mode) when the sale is Paid, else '' (no money moves).
    tx.add(
      `INSERT INTO returns (id, no, at, sale_id, items, reason, refund_mode_id, by_line, ver)
       SELECT ?1, ${RETURN_NO}, ?2, s.id, ?3, ?4, CASE WHEN s.payment_status = 'paid' THEN COALESCE(?5, s.payment_mode_id, '') ELSE '' END, ?6, ${VER}
       FROM sales AS s WHERE s.id = ?7`,
      retId, c.now, JSON.stringify(items), reason, refundModeId, c.byLine, saleId,
    );
    // A return recorded at the same moment must not take the total over what was sold.
    for (const [productId] of asked) {
      abortIf(
        tx,
        `(SELECT COALESCE(SUM(json_extract(j.value, '$.qty')), 0) FROM returns AS r, json_each(r.items) AS j
          WHERE r.sale_id = ?1 AND json_extract(j.value, '$.productId') = ?2) > ?3`,
        saleId, productId, sold.get(productId)!.qty,
      );
    }
    for (const i of items) {
      // Watches deleted since the sale are skipped (no stock row to put them in).
      tx.add(
        `INSERT INTO stock (id, product_id, warehouse_id, qty, ver) SELECT ?1, ?2, ?3, ?4, ${VER} WHERE EXISTS (SELECT 1 FROM products WHERE id = ?2)
         ON CONFLICT(product_id, warehouse_id) DO UPDATE SET qty = qty + excluded.qty, ver = excluded.ver`,
        `${i.productId}|${i.warehouseId}`, i.productId, i.warehouseId, i.qty,
      );
      tx.add(
        `INSERT INTO stock_moves (id, at, product_id, warehouse_id, qty, reason, by_line, note, ver)
         SELECT ?1, ?2, ?3, ?4, ?5, 'return', ?6, 'Return #R' || ${RETURN_NO}, ${VER} WHERE EXISTS (SELECT 1 FROM products WHERE id = ?3)`,
        crypto.randomUUID(), c.now, i.productId, i.warehouseId, i.qty, c.byLine,
      );
    }
    const value = items.reduce((a, i) => a + i.qty * i.rate, 0);
    const refundAt = tx.add(
      `INSERT INTO txns (id, at, kind, amount, account_id, category_id, note, source, return_id, sale_id, by_line, ver)
       SELECT ?1, ?2, 'expense', ?3, acc.id, ?4, 'Return #R' || ${RETURN_NO} || ' · sale #' || s.no || ' · ' || s.customer_name, 'refund', ?5, s.id, ?6, ${VER}
       FROM sales AS s, (SELECT COALESCE((SELECT account_id FROM payment_modes WHERE id = ?7),
                                         (SELECT p.account_id FROM sales AS x JOIN payment_modes AS p ON p.id = x.payment_mode_id WHERE x.id = ?8)) AS id) AS acc
       WHERE s.id = ?8 AND s.payment_status = 'paid' AND acc.id IS NOT NULL AND ?3 > 0`,
      crypto.randomUUID(), c.now, value, MC.refund, retId, c.byLine, refundModeId, saleId,
    );
    tx.audit(actorOf(c), "return.create", retId, { saleId, value, refundModeId, items: items.length }, c.ip);
    const noAt = tx.add("SELECT no FROM returns WHERE id = ?1", retId);

    try {
      const res = await tx.run();
      return { ok: true, id: retId, no: (res[noAt].results[0] as { no: number }).no, refunded: !!res[refundAt].meta.changes };
    } catch (e) {
      if (isDupId(e, "returns")) {
        const no = await numberOf(c, "returns", retId);
        if (no !== null) return { ok: true, id: retId, no };
      }
      if (isNonneg(e)) throw new ApiError(409, "Some of these watches were returned already. Close and check the sale.");
      throw e;
    }
  },
};

export const saleActions: Record<string, Action> = {
  "sale.create": createSale,
  "sale.markPaid": markPaid,
  "return.create": createReturn,
};
