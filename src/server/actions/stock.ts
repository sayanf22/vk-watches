/**
 * stock.apply (Super Admin, Staff): the four buttons on the Stock page.
 *  add     units arrived in one warehouse
 *  remove  units leave one warehouse (a reason is required)
 *  move    units go from one warehouse to another
 *  set     exact counts after counting (an 'adjusted' move per changed warehouse)
 * Every change writes stock and its stock_moves rows in one batch. The stock_nonneg
 * CHECK aborts the whole batch if a count would go below 0 (e.g. a sale happened meanwhile).
 */
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { id, int, oneOf, str } from "../validate";
import { actorOf, CATALOGUE, type Action, type ActionCtx } from "./types";

const ACTIONS = ["add", "remove", "move", "set"] as const;
/** Same list as REMOVE_REASONS in src/components/admin/pages/StockPage.tsx. */
const REMOVE_REASONS = ["Damaged", "Lost or missing", "Sent for repair", "Given as sample", "Counting mistake", "Other"] as const;

type Reason = "added" | "removed" | "moved-in" | "moved-out" | "adjusted";

const UPSERT = `INSERT INTO stock (id, product_id, warehouse_id, qty, ver) VALUES (?1, ?2, ?3, ?4, ${VER})
  ON CONFLICT(product_id, warehouse_id) DO UPDATE SET qty = qty + excluded.qty, ver = excluded.ver`;
const TAKE = `UPDATE stock SET qty = qty - ?1, ver = ${VER} WHERE product_id = ?2 AND warehouse_id = ?3`;

async function current(c: ActionCtx, productId: string) {
  const [prod, whs, stock] = await c.env.DB.batch([
    c.env.DB.prepare("SELECT id FROM products WHERE id = ?1").bind(productId),
    c.env.DB.prepare("SELECT id, name FROM warehouses"),
    c.env.DB.prepare("SELECT warehouse_id AS wh, qty FROM stock WHERE product_id = ?1").bind(productId),
  ]);
  if (!prod.results.length) throw new ApiError(404, "This product was deleted.");
  const names = new Map((whs.results as { id: string; name: string }[]).map((w) => [w.id, w.name]));
  const have = new Map((stock.results as { wh: string; qty: number }[]).map((s) => [s.wh, s.qty]));
  return { names, have };
}

const apply: Action = {
  roles: CATALOGUE,
  async run(c, input) {
    const productId = id(input.productId, "Product");
    const action = oneOf(input.action, "Action", ACTIONS);
    const note = input.note === undefined || input.note === null ? "" : str(input.note, "Note", 0, 200);
    const { names, have } = await current(c, productId);
    const whOf = (v: unknown, label: string) => {
      const w = id(v, label);
      if (!names.has(w)) throw new ApiError(400, "That warehouse was deleted. Close and try again.");
      return w;
    };

    const tx = new Tx(c.env.DB).bump({ catalogue: true });
    const after = new Map(have);
    const moves: [string, number, Reason][] = [];
    let text = note;
    let source: string | null = null;
    let takeAt = -1;

    if (action === "set") {
      const raw = input.counts;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ApiError(400, "Counts are missing.");
      const entries = Object.entries(raw as Record<string, unknown>);
      if (entries.length > 50) throw new ApiError(400, "Too many warehouses.");
      for (const [k, v] of entries) {
        const wh = whOf(k, "Warehouse");
        const n = int(v, `${names.get(wh)} count`, 0, 100_000);
        const diff = n - (have.get(wh) ?? 0);
        if (!diff) continue;
        after.set(wh, n);
        // Write the difference, so a sale recorded meanwhile is not lost. Decreases use UPDATE:
        // SQLite checks stock_nonneg on an upsert's VALUES before it sees the conflict.
        if (diff > 0) tx.add(UPSERT, `${productId}|${wh}`, productId, wh, diff);
        else tx.add(TAKE, -diff, productId, wh);
        moves.push([wh, diff, "adjusted"]);
      }
      if (!moves.length) throw new ApiError(400, "Change at least one count.");
    } else {
      const wh = whOf(input.warehouseId, "Warehouse");
      const qty = int(input.qty, "Units", 1, 100_000);
      const held = have.get(wh) ?? 0;
      if (action === "add") {
        tx.add(UPSERT, `${productId}|${wh}`, productId, wh, qty);
        after.set(wh, held + qty);
        moves.push([wh, qty, "added"]);
      } else {
        if (qty > held) throw new ApiError(409, `Only ${held} in ${names.get(wh)}.`);
        source = wh;
        takeAt = tx.add(TAKE, qty, productId, wh);
        after.set(wh, held - qty);
        if (action === "remove") {
          const reason = oneOf(input.reason, "Reason", REMOVE_REASONS);
          text = [reason, note].filter(Boolean).join(" · ");
          moves.push([wh, -qty, "removed"]);
        } else {
          const to = whOf(input.toWarehouseId, "To warehouse");
          if (to === wh) throw new ApiError(400, "Pick a different warehouse.");
          tx.add(UPSERT, `${productId}|${to}`, productId, to, qty);
          after.set(to, (have.get(to) ?? 0) + qty);
          moves.push([wh, -qty, "moved-out"], [to, qty, "moved-in"]);
        }
      }
    }

    for (const [wh, qty, reason] of moves) {
      tx.add(
        `INSERT INTO stock_moves (id, at, product_id, warehouse_id, qty, reason, by_line, note, ver) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ${VER})`,
        crypto.randomUUID(), c.now, productId, wh, qty, reason, c.byLine, text,
      );
    }
    tx.audit(actorOf(c), "stock.apply", productId, { action, moves: moves.map(([wh, qty]) => [wh, qty]), note: text }, c.ip);

    let res;
    try {
      res = await tx.run();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && source) {
        const row = await c.env.DB.prepare("SELECT qty FROM stock WHERE product_id = ?1 AND warehouse_id = ?2").bind(productId, source).first<{ qty: number }>();
        throw new ApiError(409, `Only ${row?.qty ?? 0} in ${names.get(source)}.`);
      }
      throw e;
    }
    if (takeAt >= 0 && !res[takeAt].meta.changes) throw new ApiError(409, `Only 0 in ${names.get(source!)}.`);
    const stock = Object.fromEntries(after);
    return { ok: true, stock, total: [...after.values()].reduce((a, b) => a + b, 0) };
  },
};

export const stockActions: Record<string, Action> = {
  "stock.apply": apply,
};
