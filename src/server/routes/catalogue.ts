/**
 * GET /api/catalogue?cs=N: the customer catalogue, built here so a browser only ever
 * receives one price tier and a sold-out flag (never stock counts or other prices).
 *
 *  - live customer cookie: prices for the session's customer type
 *  - otherwise an admin cookie: preview with allPrices
 *  - neither: 401 {ended: 'admin' | 'expired' | null} so the page can explain why
 * cs = the meta cat_seq the browser already has; when unchanged the answer is
 * {same: true, session} (the session part carries extra time the Super Admin added).
 */
import { CORE_CATEGORIES } from "../../lib/admin/model";
import { defaultSettings } from "../../lib/settings";
import type { Catalogue, CatalogueProduct, CustomerType, ProductSpec, SiteSettings } from "../../lib/types";
import type { Env } from "../cf";
import { json } from "../http";
import { endedWhy, getAdmin, getCustomer, isLive } from "../session";

const NEW_FOR_DAYS = 7;
const TYPES: CustomerType[] = ["wholesale", "reseller", "regular"];

interface ProductRow {
  id: string;
  code: string;
  name: string;
  brand_id: string;
  category_ids: string;
  price_wholesale: number;
  price_reseller: number;
  price_regular: number;
  photos: string;
  specs: string;
  created_at: number;
}

function parse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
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
  const preview = tier === null;

  const csParam = new URL(req.url).searchParams.get("cs");
  const known = csParam !== null && /^\d{1,15}$/.test(csParam) ? Number(csParam) : null;
  if (known !== null) {
    const m = await env.DB.prepare("SELECT v FROM meta WHERE k = 'cat_seq'").first<{ v: number }>();
    if (m && m.v === known) return json({ same: true, cs: m.v, session });
  }

  const [metaR, productsR, brandsR, categoriesR, stockR, settingsR] = await env.DB.batch([
    env.DB.prepare("SELECT v FROM meta WHERE k = 'cat_seq'"),
    env.DB.prepare(
      `SELECT id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, created_at
       FROM products WHERE hidden = 0 ORDER BY created_at DESC`,
    ),
    env.DB.prepare("SELECT id, name FROM brands"),
    env.DB.prepare("SELECT id, name FROM categories ORDER BY rowid"),
    env.DB.prepare("SELECT product_id, SUM(qty) AS total FROM stock GROUP BY product_id"),
    env.DB.prepare("SELECT k, v FROM settings"),
  ]);

  const brandName = new Map((brandsR.results as { id: string; name: string }[]).map((b) => [b.id, b.name]));
  const cats = categoriesR.results as { id: string; name: string }[];
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const total = new Map((stockR.results as { product_id: string; total: number }[]).map((s) => [s.product_id, Number(s.total) || 0]));
  const nameOf = (m: Map<string, string>, id: string) => m.get(id) ?? "Removed";

  const products: CatalogueProduct[] = (productsR.results as unknown as ProductRow[]).map((p) => {
    const brand = nameOf(brandName, p.brand_id);
    const categoryIds = parse<string[]>(p.category_ids, []);
    const photos = parse<string[]>(p.photos, []);
    const prices: Record<CustomerType, number> = { wholesale: p.price_wholesale, reseller: p.price_reseller, regular: p.price_regular };
    const out: CatalogueProduct = {
      id: p.id,
      code: p.code,
      name: p.name,
      brand,
      category: nameOf(catName, categoryIds[0] ?? ""),
      categories: categoryIds.map((id) => nameOf(catName, id)),
      price: prices[tier ?? "regular"],
      soldOut: (total.get(p.id) ?? 0) <= 0,
      isNew: now - p.created_at <= NEW_FOR_DAYS * 86_400_000,
      addedAt: p.created_at,
      specs: parse<ProductSpec[]>(p.specs, []).filter((s) => s && typeof s.value === "string" && s.value.trim()),
      photos: (photos.length ? photos : ["/brand/vk-dark.png"]).map((src, i) => ({ src, alt: `${brand} ${p.name}, photo ${i + 1}` })),
    };
    if (preview) out.allPrices = prices;
    return out;
  });

  const usedCats = new Set(products.flatMap((p) => p.categories));
  const usedBrands = new Set(products.map((p) => p.brand));
  // Unisex, Men, Women and Premium Range always show, in that order. Other categories show once a watch uses them.
  const names = cats.map((c) => c.name);
  const core = CORE_CATEGORIES.filter((n) => names.includes(n));
  const others = names.filter((n) => !CORE_CATEGORIES.includes(n) && usedCats.has(n));
  const result: Catalogue = {
    categories: [...core, ...others],
    brands: [...brandName.values()].filter((n) => usedBrands.has(n)).sort(),
    products,
  };

  const settings: SiteSettings = { ...defaultSettings };
  for (const r of settingsR.results as { k: string; v: string }[]) if (r.k in settings) settings[r.k as keyof SiteSettings] = r.v;
  const cs = (metaR.results[0] as { v: number } | undefined)?.v ?? 0;

  return json({ cs, catalogue: result, session, settings });
}

export const catalogueRoutes = {
  "GET /api/catalogue": catalogue,
};
