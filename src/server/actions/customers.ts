/**
 * Customer profiles. One mobile number = one customer: adding or editing with a number
 * that someone already has answers 409 with that customer's id, so the panel can reuse it.
 * Add: Super Admin and Accounts. Edit and delete: Super Admin (delete only without sales).
 */
import { digits10 } from "../../lib/settings";
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { id, mobile, oneOf, str } from "../validate";
import { actorOf, BOOKS, SUPER, type Action, type ActionCtx, type Input } from "./types";

const TYPES = ["wholesale", "reseller", "regular"] as const;
const KINDS = ["individual", "business"] as const;

function fields(input: Input) {
  const kind = oneOf(input.kind ?? "individual", "Customer kind", KINDS);
  const name = str(input.name, "Name", 2, 60);
  const mob = mobile(digits10(typeof input.mobile === "string" ? input.mobile : ""));
  const type = oneOf(input.type, "Customer type", TYPES);
  const businessName = kind === "business" ? str(input.businessName, "Business name", 2, 60) : "";
  const notes = input.notes === undefined ? "" : str(input.notes, "Notes", 0, 300);
  return { kind, name, mobile: mob, type, businessName, notes };
}

async function mobileFree(c: ActionCtx, mob: string, exceptId: string): Promise<void> {
  const hit = await c.env.DB.prepare("SELECT id, name FROM customers WHERE mobile = ?1").bind(mob).first<{ id: string; name: string }>();
  if (hit && hit.id !== exceptId) throw new ApiError(409, `${hit.name} already has this number.`, { existingId: hit.id });
}

const add: Action = {
  roles: BOOKS,
  async run(c, input) {
    const f = fields(input);
    await mobileFree(c, f.mobile, "");
    const newId = crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    tx.add(
      `INSERT INTO customers (id, name, mobile, type, kind, business_name, notes, created_at, last_seen_at, visits, source, ver)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, NULL, 0, 'admin', ${VER})`,
      newId, f.name, f.mobile, f.type, f.kind, f.businessName, f.notes, c.now,
    );
    tx.audit(actorOf(c), "customer.add", newId, { name: f.name, type: f.type, kind: f.kind }, c.ip);
    await tx.run();
    return { ok: true, id: newId };
  },
};

const update: Action = {
  roles: SUPER,
  async run(c, input) {
    const customerId = id(input.id, "Customer");
    const f = fields(input);
    await mobileFree(c, f.mobile, customerId);
    const tx = new Tx(c.env.DB).bump();
    const i = tx.add(
      `UPDATE customers SET name = ?1, mobile = ?2, type = ?3, kind = ?4, business_name = ?5, notes = ?6, ver = ${VER} WHERE id = ?7`,
      f.name, f.mobile, f.type, f.kind, f.businessName, f.notes, customerId,
    );
    tx.audit(actorOf(c), "customer.update", customerId, { name: f.name, type: f.type, kind: f.kind }, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This customer was deleted.");
    return { ok: true, id: customerId };
  },
};

const remove: Action = {
  roles: SUPER,
  async run(c, input) {
    const customerId = id(input.id, "Customer");
    const sale = await c.env.DB.prepare("SELECT 1 AS x FROM sales WHERE customer_id = ?1 LIMIT 1").bind(customerId).first();
    if (sale) throw new ApiError(409, "This customer has purchases, so they can't be deleted.");
    const tx = new Tx(c.env.DB).bump();
    // A customer who is in the catalogue right now: that visit ends with the delete.
    tx.add(
      `UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER} WHERE kind = 'customer' AND customer_id = ?2 AND ended_at IS NULL`,
      c.now, customerId,
    );
    const del = tx.add("DELETE FROM customers WHERE id = ?1", customerId);
    tx.tomb("customers", customerId);
    tx.audit(actorOf(c), "customer.delete", customerId, undefined, c.ip);
    let res;
    try {
      res = await tx.run();
    } catch (e) {
      if (String(e instanceof Error ? e.message : e).includes("FOREIGN KEY")) {
        throw new ApiError(409, "This customer has purchases now, so they can't be deleted.");
      }
      throw e;
    }
    if (!res[del].meta.changes) throw new ApiError(404, "This customer was already deleted.");
    return { ok: true };
  },
};

export const customerActions: Record<string, Action> = {
  "customer.add": add,
  "customer.update": update,
  "customer.delete": remove,
};
