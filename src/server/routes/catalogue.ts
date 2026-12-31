/**
 * GET /api/catalogue?cs=N: the customer catalogue, built here so a browser only ever
 * receives one price tier and a sold-out flag (never stock counts or other prices).
 *
 *  - live customer cookie: prices for the session's customer type
 *  - otherwise an admin cookie: preview with allPrices
 *  - neither: 401 {ended: 'admin' | 'expired' | null} so the page can explain why
 * cs = the meta cat_seq the browser already has; when unchanged the answer is
 * {same: true, session} (the session part carries extra time the Super Admin added).
 *
 * The database builds each product as JSON text and the Worker only joins them: building
 * them in JavaScript passed the free plan's 10 ms CPU at a few hundred products.
 *
 * What it built is kept in this Worker isolate until cat_seq moves (see `built`).
 */
import { CORE_CATEGORIES } from "../../lib/admin/model";
import { defaultSettings } from "../../lib/settings";
import type { Catalogue, CustomerType, SiteSettings } from "../../lib/types";
import type { Env } from "../cf";
import { json } from "../http";
import { endedWhy, getAdmin, getCustomer, isLive } from "../session";

const NEW_FOR_DAYS = 7;
const TYPES: CustomerType[] = ["wholesale", "reseller", "regular"];
const PRICE_COLUMN: Record<CustomerType, string> = { wholesale: "price_wholesale", reseller: "price_reseller", regular: "price_regular" };

/** The most photos and categories/details product.save stores (actions/products.ts), so positions 0..n-1 cover every list. */
const MAX_PHOTOS = 8;
const MAX_ITEMS = 10;
const NO_PHOTO = `'["/brand/vk-dark.png"]'`;

/** The name for an id in the {id: name} JSON object `map`, or 'Removed'. */
const named = (map: string, idSql: string) => `COALESCE(json_extract(${map}, '$."' || ${idSql} || '"'), 'Removed')`;

/**
 * SQL for a JSON array of item(path) for positions 0..n-1, where item gives JSON text or NULL to skip.
 * Positions instead of json_each: D1 counts every json_each row as a row read.
 */
const jsonList = (n: number, item: (path: string, i: number) => string) =>
  `json('[' || substr(${Array.from({ length: n }, (_, i) => `COALESCE(',' || ${item(`'$[${i}]'`, i)}, '')`).join(" || ")}, 2) || ']')`;

/**
 * One row per visible product, newest first: j = the CatalogueProduct (lib/types.ts) as JSON,
 * b and c = its brand id and category ids for the filter lists. ?1 = now.
 * `preview` adds allPrices (admins only). Only constants are interpolated.
 */
function productsSql(price: string, preview: boolean): string {
  const categories = jsonList(MAX_ITEMS, (at) =>
    `CASE WHEN json_type(p.cats, ${at}) IS NOT NULL THEN json_quote(${named("p.cm", `json_extract(p.cats, ${at})`)}) END`);
  // Details with a blank value are left out. The trim characters are the whitespace a value could hold.
  const specs = jsonList(MAX_ITEMS, (at, i) =>
    `CASE WHEN json_type(p.specs, '$[${i}].value') = 'text' AND trim(json_extract(p.specs, '$[${i}].value'), char(9, 10, 11, 12, 13, 32, 160)) <> ''
     THEN json_extract(p.specs, ${at}) END`);
  const photos = jsonList(MAX_PHOTOS, (at, i) =>
    `CASE WHEN json_type(p.photos, ${at}) IS NOT NULL
     THEN json_object('src', json_extract(p.photos, ${at}), 'alt', p.brand || ' ' || p.name || ', photo ${i + 1}') END`);
  // LIMIT -1 OFFSET 0 keeps SQLite from merging p into the outer query, which would read the
  // brand and category names again for every use.
  return `WITH p AS (SELECT id, code, name, brand_id, price_wholesale, price_reseller, price_regular, created_at,
    ${named("(SELECT json_group_object(id, name) FROM brands)", "brand_id")} AS brand,
    (SELECT json_group_object(id, name) FROM categories) AS cm,
    CASE WHEN json_valid(category_ids) THEN category_ids ELSE '[]' END AS cats,
    CASE WHEN json_valid(specs) THEN specs ELSE '[]' END AS specs,
    CASE WHEN NOT json_valid(photos) THEN ${NO_PHOTO} WHEN json_array_length(photos) > 0 THEN photos ELSE ${NO_PHOTO} END AS photos
    FROM products WHERE hidden = 0 ORDER BY created_at DESC LIMIT -1 OFFSET 0)
  SELECT p.brand_id AS b, p.cats AS c, json_object(
    'id', p.id, 'code', p.code, 'name', p.name,
    'brand', p.brand,
    'category', ${named("p.cm", "json_extract(p.cats, '$[0]')")},
    'categories', ${categories},
    'price', p.${price},
    'soldOut', json(CASE WHEN COALESCE((SELECT SUM(s.qty) FROM stock AS s WHERE s.product_id = p.id), 0) <= 0 THEN 'true' ELSE 'false' END),
    'isNew', json(CASE WHEN ?1 - p.created_at <= ${NEW_FOR_DAYS * 86_400_000} THEN 'true' ELSE 'false' END),
    'addedAt', p.created_at,
    'specs', ${specs},
    'photos', ${photos}${preview ? ",\n    'allPrices', json_object('wholesale', p.price_wholesale, 'reseller', p.price_reseller, 'regular', p.price_regular)" : ""}
  ) AS j
  FROM p`;
}

/** The response's "catalogue" and "settings" JSON, built when cat_seq was `cs`. */
interface Built {
  cs: number;
  at: number;
  catalogue: string;
  settings: string;
}

/**
 * One entry per price tier and one for the admin preview; nothing in them belongs to one visitor.
 * A repeat load then reads 2 rows instead of about 6 per product, so reloading can't use up D1's
 * daily rows read. isNew depends on the clock, so an entry is rebuilt after an hour.
 */
const built = new Map<CustomerType | "preview", Built>();
const BUILT_MS = 3_600_000;

/** Reads the catalogue for one price tier (null = admin preview), with the cat_seq it belongs to. */
async function build(env: Env, tier: CustomerType | null, now: number): Promise<Built> {
  const [metaR, productsR, brandsR, categoriesR, settingsR] = await env.DB.batch([
    env.DB.prepare("SELECT v FROM meta WHERE k = 'cat_seq'"),
    env.DB.prepare(productsSql(PRICE_COLUMN[tier ?? "regular"], tier === null)).bind(now),
    env.DB.prepare("SELECT id, name FROM brands"),
    env.DB.prepare("SELECT id, name FROM categories ORDER BY rowid"),
    env.DB.prepare("SELECT k, v FROM settings"),
  ]);
  const rows = productsR.results as unknown as { b: string; c: string; j: string }[];
  const brandName = new Map((brandsR.results as { id: string; name: string }[]).map((b) => [b.id, b.name]));
  const cats = categoriesR.results as { id: string; name: string }[];
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const nameOf = (m: Map<string, string>, id: string) => m.get(id) ?? "Removed";

  const usedBrands = new Set(rows.map((r) => nameOf(brandName, r.b)));
  const usedCats = new Set([...new Set(rows.map((r) => r.c))].flatMap((c) => (JSON.parse(c) as string[]).map((id) => nameOf(catName, id))));
  // Unisex, Men, Women and Premium Range always show, in that order. Other categories show once a watch uses them.
  const names = cats.map((c) => c.name);
  const core = CORE_CATEGORIES.filter((n) => names.includes(n));
  const others = names.filter((n) => !CORE_CATEGORIES.includes(n) && usedCats.has(n));
  const filters: Omit<Catalogue, "products"> = {
    categories: [...core, ...others],
    brands: [...brandName.values()].filter((n) => usedBrands.has(n)).sort(),
  };

  const settings: SiteSettings = { ...defaultSettings };
  for (const r of settingsR.results as { k: string; v: string }[]) if (r.k in settings) settings[r.k as keyof SiteSettings] = r.v;

  return {
    cs: (metaR.results[0] as { v: number } | undefined)?.v ?? 0,
    at: now,
    // {categories, brands, products}. The products are JSON text already, so they are joined in as they are.
    catalogue: `${JSON.stringify(filters).slice(0, -1)},"products":[${rows.map((r) => r.j).join(",")}]}`,
    settings: JSON.stringify(settings),
  };
}

async function catalogue(req: Request, env: Env): Promise<Response> {
  const cust = await getCustomer(env, req);
  const now = Date.now();
  let tier: CustomerType | null = null;
  let session: { name: string; startedAt: number; expiresAt: number } | null = null;
  if (cust && isLive(cust, now)) {
    tier = TYPES.includes(cust.customer_type as CustomerType) ? (cust.customer_type as CustomerType) : "regular";
    session = { name: cust.name, startedAt: cust.started_at, expiresAt: cust.expires_at ?? 0 };
  } else if (!(await getAdmin(env, req, now))) {
    return json({ ended: endedWhy(cust, now) }, 401);
  }

  const csParam = new URL(req.url).searchParams.get("cs");
  const known = csParam !== null && /^\d{1,15}$/.test(csParam) ? Number(csParam) : null;
  const m = await env.DB.prepare("SELECT v FROM meta WHERE k = 'cat_seq'").first<{ v: number }>();
  if (m && m.v === known) return json({ same: true, cs: m.v, session });

  const key = tier ?? "preview";
  let b = built.get(key);
  if (!b || b.cs !== m?.v || now - b.at >= BUILT_MS) {
    b = await build(env, tier, now);
    built.set(key, b);
  }

  const body = `{"cs":${JSON.stringify(b.cs)},"catalogue":${b.catalogue},"session":${JSON.stringify(session)},"settings":${b.settings}}`;
  return new Response(body, { headers: { "content-type": "application/json; charset=utf-8" } });
}

export const catalogueRoutes = {
  "GET /api/catalogue": catalogue,
};
