/**
 * Products (Super Admin, Staff). Same rules as the product form:
 * code unique (any case), brand and categories must exist, 3 prices,
 * 1-8 photos uploaded through /api/admin/media, up to 10 details.
 * Opening stock is only taken when a product is created; after that stock changes in Stock.
 */
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { arrayOf, bool, id, int, str } from "../validate";
import { actorOf, CATALOGUE, type Action, type ActionCtx, type Input } from "./types";

const PHOTO_URL = /^\/api\/media\/([0-9a-f]{64})$/;

function obj(v: unknown, label: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new ApiError(400, `${label} is missing.`);
  return v as Record<string, unknown>;
}

interface Clean {
  name: string;
  code: string;
  brandId: string;
  categoryIds: string[];
  prices: Record<"wholesale" | "reseller" | "regular", number>;
  photos: string[];
  specs: { label: string; value: string }[];
  hidden: boolean;
}

function clean(input: Input): Clean {
  const prices = obj(input.prices, "Prices");
  const categoryIds = [...new Set(arrayOf(input.categoryIds, "Categories", 10, (v) => id(v, "Category")))];
  if (!categoryIds.length) throw new ApiError(400, "Pick at least one category.");
  const photos = arrayOf(input.photos, "Photos", 8, (v) => {
    if (typeof v !== "string" || !PHOTO_URL.test(v)) throw new ApiError(400, "A photo is not valid. Add it again.");
    return v;
  });
  if (!photos.length) throw new ApiError(400, "Add at least one photo.");
  return {
    name: str(input.name, "Watch name", 2, 80),
    code: str(input.code, "Product code", 1, 20).toUpperCase(),
    brandId: id(input.brandId, "Brand"),
    categoryIds,
    prices: {
      wholesale: int(prices.wholesale, "Wholesale price", 1, 10_000_000),
      reseller: int(prices.reseller, "Reseller price", 1, 10_000_000),
      regular: int(prices.regular, "Normal price", 1, 10_000_000),
    },
    photos,
    specs:
      input.specs === undefined
        ? []
        : arrayOf(input.specs, "Details", 10, (v) => {
            const s = obj(v, "Detail");
            return { label: str(s.label, "Detail name", 1, 30), value: str(s.value, "Detail", 1, 80) };
          }),
    hidden: input.hidden === undefined ? false : bool(input.hidden, "Hide from customers"),
  };
}

/** Checks brand, categories, code and photos in one batch on each database. */
async function checkRefs(c: ActionCtx, p: Clean, productId: string, warehouseIds: string[]): Promise<void> {
  const db = c.env.DB;
  const catMarks = p.categoryIds.map((_, i) => `?${i + 1}`).join(", ");
  const stmts = [
    db.prepare("SELECT id FROM brands WHERE id = ?1").bind(p.brandId),
    db.prepare(`SELECT COUNT(*) AS n FROM categories WHERE id IN (${catMarks})`).bind(...p.categoryIds),
    db.prepare("SELECT id FROM products WHERE code = ?1 AND id <> ?2").bind(p.code, productId),
  ];
  if (warehouseIds.length) {
    stmts.push(db.prepare(`SELECT COUNT(*) AS n FROM warehouses WHERE id IN (${warehouseIds.map((_, i) => `?${i + 1}`).join(", ")})`).bind(...warehouseIds));
  }
  const photoIds = [...new Set(p.photos.map((u) => PHOTO_URL.exec(u)![1]))];
  const [refs, found] = await Promise.all([
    db.batch(stmts),
    c.env.MEDIA.prepare(`SELECT id FROM photos WHERE id IN (${photoIds.map((_, i) => `?${i + 1}`).join(", ")})`)
      .bind(...photoIds)
      .all<{ id: string }>(),
  ]);
  if (!refs[0].results.length) throw new ApiError(400, "Pick a brand. That one was deleted.");
  if ((refs[1].results[0] as { n: number }).n !== p.categoryIds.length) throw new ApiError(400, "A category was deleted. Pick the categories again.");
  if (refs[2].results.length) throw new ApiError(409, "Another product has this code.");
  if (warehouseIds.length && (refs[3].results[0] as { n: number }).n !== warehouseIds.length) {
    throw new ApiError(400, "A warehouse was deleted. Close the form and try again.");
  }
  if (found.results.length !== photoIds.length) throw new ApiError(400, "A photo is missing. Add it again.");
}

/** Maps a UNIQUE race on the code to the same message as the check. */
async function runTx(tx: Tx) {
  try {
    return await tx.run();
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && e.extra?.table === "products") throw new ApiError(409, "Another product has this code.");
    throw e;
  }
}

const saveProduct: Action = {
  roles: CATALOGUE,
  async run(c, input) {
    const productId = input.id === undefined || input.id === null ? null : id(input.id, "Product");
    const p = clean(input);
    let opening: [string, number][] = [];
    if (!productId && input.openingStock !== undefined && input.openingStock !== null) {
      const raw = obj(input.openingStock, "Opening stock");
      if (Object.keys(raw).length > 50) throw new ApiError(400, "Opening stock has too many warehouses.");
      opening = Object.entries(raw).map(([wh, qty]) => [id(wh, "Warehouse"), int(qty, "Opening stock", 0, 100_000)] as [string, number]);
      opening = opening.filter(([, qty]) => qty > 0);
    }
    await checkRefs(c, p, productId ?? "", opening.map(([wh]) => wh));

    const cols = [
      p.code,
      p.name,
      p.brandId,
      JSON.stringify(p.categoryIds),
      p.prices.wholesale,
      p.prices.reseller,
      p.prices.regular,
      JSON.stringify(p.photos),
      JSON.stringify(p.specs),
      p.hidden ? 1 : 0,
    ];
    const tx = new Tx(c.env.DB).bump({ catalogue: true });
    const newId = productId ?? crypto.randomUUID();
    let i: number;
    if (productId) {
      i = tx.add(
        `UPDATE products SET code = ?1, name = ?2, brand_id = ?3, category_ids = ?4, price_wholesale = ?5, price_reseller = ?6,
         price_regular = ?7, photos = ?8, specs = ?9, hidden = ?10, ver = ${VER} WHERE id = ?11`,
        ...cols,
        productId,
      );
    } else {
      tx.add("UPDATE meta SET v = v + 1 WHERE k = 'product_no'");
      i = tx.add(
        `INSERT INTO products (code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, hidden, id, created_at, ver)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ${VER})`,
        ...cols,
        newId,
        c.now,
      );
      for (const [wh, qty] of opening) {
        tx.add(
          `INSERT INTO stock (id, product_id, warehouse_id, qty, ver) VALUES (?1, ?2, ?3, ?4, ${VER})
           ON CONFLICT(product_id, warehouse_id) DO UPDATE SET qty = qty + excluded.qty, ver = excluded.ver`,
          `${newId}|${wh}`, newId, wh, qty,
        );
        tx.add(
          `INSERT INTO stock_moves (id, at, product_id, warehouse_id, qty, reason, by_line, note, ver) VALUES (?1, ?2, ?3, ?4, ?5, 'added', ?6, '', ${VER})`,
          crypto.randomUUID(), c.now, newId, wh, qty, c.byLine,
        );
      }
    }
    tx.audit(actorOf(c), "product.save", newId, { code: p.code, name: p.name, created: !productId, opening: Object.fromEntries(opening) }, c.ip);
    const res = await runTx(tx);
    if (!res[i].meta.changes) throw new ApiError(404, "This product was deleted.");
    return { ok: true, id: newId, code: p.code };
  },
};

const deleteProduct: Action = {
  roles: CATALOGUE,
  async run(c, input) {
    const productId = id(input.id, "Product");
    const tx = new Tx(c.env.DB).bump({ catalogue: true });
    tx.add(
      `INSERT INTO tombstones (id, tbl, row_id, ver) SELECT 'stock:' || id, 'stock', id, ${VER} FROM stock WHERE product_id = ?1
       ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
      productId,
    );
    tx.add("DELETE FROM stock WHERE product_id = ?1", productId);
    const del = tx.add("DELETE FROM products WHERE id = ?1", productId);
    tx.tomb("products", productId);
    tx.audit(actorOf(c), "product.delete", productId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(404, "This product was already deleted.");
    return { ok: true };
  },
};

export const productActions: Record<string, Action> = {
  "product.save": saveProduct,
  "product.delete": deleteProduct,
};
