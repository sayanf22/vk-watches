/**
 * Simple named lists: warehouses and categories / brands (Super Admin, Staff),
 * payment modes (Super Admin, Accounts). Same rules as the panel forms:
 * names are case-insensitively unique, and a row in use can't be deleted.
 */
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { bool, id, str } from "../validate";
import { actorOf, BOOKS, CATALOGUE, type Action, type ActionCtx, type Input } from "./types";

/* ---------- warehouses ---------- */

const saveWarehouse: Action = {
  roles: CATALOGUE,
  async run(c, input) {
    const whId = input.id === undefined || input.id === null ? null : id(input.id, "Warehouse");
    const name = str(input.name, "Name", 2, 40);
    const place = input.place === undefined ? "" : str(input.place, "Address or note", 0, 80);
    const dup = await c.env.DB.prepare("SELECT id FROM warehouses WHERE lower(name) = lower(?1) AND id <> ?2")
      .bind(name, whId ?? "")
      .first();
    if (dup) throw new ApiError(409, "This name is already used.");
    const tx = new Tx(c.env.DB).bump();
    const newId = whId ?? crypto.randomUUID();
    const i = whId
      ? tx.add(`UPDATE warehouses SET name = ?1, place = ?2, ver = ${VER} WHERE id = ?3`, name, place, whId)
      : tx.add(`INSERT INTO warehouses (id, name, place, created_at, ver) VALUES (?1, ?2, ?3, ?4, ${VER})`, newId, name, place, c.now);
    tx.audit(actorOf(c), "warehouse.save", newId, { name, place }, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This warehouse was deleted.");
    return { ok: true, id: newId };
  },
};

const deleteWarehouse: Action = {
  roles: CATALOGUE,
  async run(c, input) {
    const whId = id(input.id, "Warehouse");
    const row = await c.env.DB.prepare("SELECT COALESCE(SUM(qty), 0) AS units FROM stock WHERE warehouse_id = ?1").bind(whId).first<{ units: number }>();
    const units = row?.units ?? 0;
    if (units > 0) throw new ApiError(409, `It has ${units} units, so it can't be deleted. Move the stock out first.`);
    const tx = new Tx(c.env.DB).bump();
    tx.add(
      `INSERT INTO tombstones (id, tbl, row_id, ver) SELECT 'stock:' || id, 'stock', id, ${VER} FROM stock WHERE warehouse_id = ?1
       ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
      whId,
    );
    // Only empty stock rows can be here; if stock arrived meanwhile, the warehouse delete fails on its foreign key.
    tx.add("DELETE FROM stock WHERE warehouse_id = ?1 AND qty = 0", whId);
    const del = tx.add("DELETE FROM warehouses WHERE id = ?1", whId);
    tx.tomb("warehouses", whId);
    tx.audit(actorOf(c), "warehouse.delete", whId, undefined, c.ip);
    let res;
    try {
      res = await tx.run();
    } catch (e) {
      if (String(e instanceof Error ? e.message : e).includes("FOREIGN KEY")) {
        throw new ApiError(409, "It has stock now, so it can't be deleted. Move the stock out first.");
      }
      throw e;
    }
    if (!res[del].meta.changes) throw new ApiError(404, "This warehouse was already deleted.");
    return { ok: true };
  },
};

/* ---------- categories and brands ---------- */

type ListTable = "categories" | "brands";

/** How many products use this category or brand. */
async function usedBy(c: ActionCtx, table: ListTable, rowId: string): Promise<number> {
  const sql =
    table === "categories"
      ? "SELECT COUNT(*) AS n FROM products, json_each(products.category_ids) AS j WHERE j.value = ?1"
      : "SELECT COUNT(*) AS n FROM products WHERE brand_id = ?1";
  return (await c.env.DB.prepare(sql).bind(rowId).first<{ n: number }>())?.n ?? 0;
}

async function nameFree(c: ActionCtx, table: ListTable | "payment_modes", name: string, exceptId: string): Promise<void> {
  const dup = await c.env.DB.prepare(`SELECT id FROM ${table} WHERE name = ?1 COLLATE NOCASE AND id <> ?2`).bind(name, exceptId).first();
  if (dup) throw new ApiError(409, `${name} is already there.`);
}

function namedActions(table: ListTable, prefix: "category" | "brand"): Record<string, Action> {
  const label = prefix === "category" ? "Category" : "Brand";
  const add: Action = {
    roles: CATALOGUE,
    async run(c, input) {
      const name = str(input.name, "Name", 2, 30);
      await nameFree(c, table, name, "");
      const newId = crypto.randomUUID();
      const tx = new Tx(c.env.DB).bump({ catalogue: true });
      tx.add(`INSERT INTO ${table} (id, name, ver) VALUES (?1, ?2, ${VER})`, newId, name);
      tx.audit(actorOf(c), `${prefix}.add`, newId, { name }, c.ip);
      await tx.run();
      return { ok: true, id: newId };
    },
  };
  const rename: Action = {
    roles: CATALOGUE,
    async run(c, input) {
      const rowId = id(input.id, label);
      const name = str(input.name, "Name", 2, 30);
      await nameFree(c, table, name, rowId);
      const tx = new Tx(c.env.DB).bump({ catalogue: true });
      const i = tx.add(`UPDATE ${table} SET name = ?1, ver = ${VER} WHERE id = ?2`, name, rowId);
      tx.audit(actorOf(c), `${prefix}.rename`, rowId, { name }, c.ip);
      const res = await tx.run();
      if (!res[i].meta.changes) throw new ApiError(404, `This ${label.toLowerCase()} was deleted.`);
      return { ok: true };
    },
  };
  const remove: Action = {
    roles: CATALOGUE,
    async run(c, input) {
      const rowId = id(input.id, label);
      const n = await usedBy(c, table, rowId);
      if (n > 0) throw new ApiError(409, `${n} products use it, so it can't be deleted.`);
      const tx = new Tx(c.env.DB).bump({ catalogue: true });
      const inUse =
        table === "categories"
          ? "EXISTS (SELECT 1 FROM products, json_each(products.category_ids) AS j WHERE j.value = ?1)"
          : "EXISTS (SELECT 1 FROM products WHERE brand_id = ?1)";
      const del = tx.add(`DELETE FROM ${table} WHERE id = ?1 AND NOT ${inUse}`, rowId);
      // Tombstone only when the row is really gone (a product may have started using it meanwhile).
      tx.add(
        `INSERT INTO tombstones (id, tbl, row_id, ver) SELECT ?2, ?3, ?1, ${VER} WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE id = ?1)
         ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
        rowId, `${table}:${rowId}`, table,
      );
      tx.audit(actorOf(c), `${prefix}.delete`, rowId, undefined, c.ip);
      const res = await tx.run();
      if (!res[del].meta.changes) throw new ApiError(409, "Products use it now, so it can't be deleted.");
      return { ok: true };
    },
  };
  return { [`${prefix}.add`]: add, [`${prefix}.rename`]: rename, [`${prefix}.delete`]: remove };
}

/* ---------- payment modes ---------- */

async function accountExists(c: ActionCtx, accountId: string): Promise<void> {
  const row = await c.env.DB.prepare("SELECT id FROM accounts WHERE id = ?1").bind(accountId).first();
  if (!row) throw new ApiError(400, "Pick an account in Money Manager.");
}

const addMode: Action = {
  roles: BOOKS,
  async run(c, input) {
    const name = str(input.name, "Name", 2, 30);
    const accountId = id(input.accountId, "Account");
    await nameFree(c, "payment_modes", name, "");
    await accountExists(c, accountId);
    const newId = crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    tx.add(`INSERT INTO payment_modes (id, name, active, account_id, ver) VALUES (?1, ?2, 1, ?3, ${VER})`, newId, name, accountId);
    tx.audit(actorOf(c), "paymentMode.add", newId, { name, accountId }, c.ip);
    await tx.run();
    return { ok: true, id: newId };
  },
};

const updateMode: Action = {
  roles: BOOKS,
  async run(c, input: Input) {
    const modeId = id(input.id, "Payment mode");
    const sets: string[] = [];
    const params: unknown[] = [];
    const detail: Record<string, unknown> = {};
    if (input.name !== undefined) {
      const name = str(input.name, "Name", 2, 30);
      await nameFree(c, "payment_modes", name, modeId);
      params.push(name);
      sets.push(`name = ?${params.length}`);
      detail.name = name;
    }
    if (input.active !== undefined) {
      const active = bool(input.active, "On");
      params.push(active ? 1 : 0);
      sets.push(`active = ?${params.length}`);
      detail.active = active;
    }
    if (input.accountId !== undefined) {
      const accountId = input.accountId === null || input.accountId === "" ? null : id(input.accountId, "Account");
      if (accountId) await accountExists(c, accountId);
      params.push(accountId);
      sets.push(`account_id = ?${params.length}`);
      detail.accountId = accountId;
    }
    if (!sets.length) throw new ApiError(400, "Nothing to change.");
    params.push(modeId);
    const tx = new Tx(c.env.DB).bump();
    const i = tx.add(`UPDATE payment_modes SET ${sets.join(", ")}, ver = ${VER} WHERE id = ?${params.length}`, ...params);
    tx.audit(actorOf(c), "paymentMode.update", modeId, detail, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This payment mode was deleted.");
    return { ok: true };
  },
};

const deleteMode: Action = {
  roles: BOOKS,
  async run(c, input) {
    const modeId = id(input.id, "Payment mode");
    const used = await c.env.DB.prepare(
      "SELECT EXISTS (SELECT 1 FROM sales WHERE payment_mode_id = ?1) OR EXISTS (SELECT 1 FROM returns WHERE refund_mode_id = ?1) AS used",
    )
      .bind(modeId)
      .first<{ used: number }>();
    if (used?.used) throw new ApiError(409, "It's used in sales records, so it can't be deleted. Turn it off instead.");
    const tx = new Tx(c.env.DB).bump();
    const del = tx.add("DELETE FROM payment_modes WHERE id = ?1", modeId);
    tx.tomb("payment_modes", modeId);
    tx.audit(actorOf(c), "paymentMode.delete", modeId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(404, "This payment mode was already deleted.");
    return { ok: true };
  },
};

export const listActions: Record<string, Action> = {
  "warehouse.save": saveWarehouse,
  "warehouse.delete": deleteWarehouse,
  ...namedActions("categories", "category"),
  ...namedActions("brands", "brand"),
  "paymentMode.add": addMode,
  "paymentMode.update": updateMode,
  "paymentMode.delete": deleteMode,
};
