/**
 * Catalogue service.
 *
 * FRONTEND PHASE: builds the customer view from the demo database, so products
 * and stock changed in the Staff/Accounts panels show here.
 * BACKEND PHASE: replaced by GET /api/catalogue. The Worker reads the price view
 * from the session cookie and returns only that price and a sold-out flag, so a
 * reseller's browser never receives wholesale prices or stock counts.
 */
import { CORE_CATEGORIES, nameOf, readDB, totalStock } from "./admin/db";
import type { Catalogue, CatalogueProduct } from "./types";

const NEW_FOR_DAYS = 7;

export async function getCatalogue(): Promise<Catalogue> {
  await new Promise((r) => setTimeout(r, 250));
  return buildCatalogue();
}

/** preview = an admin looking at the catalogue: shows all three prices. */
export function buildCatalogue(preview = false): Catalogue {
  const db = readDB();
  // Temporary until GET /api/catalogue (stage 3) picks the price from the session on the server.
  const view = "regular";
  const now = Date.now();
  const products: CatalogueProduct[] = db.products
    .filter((p) => !p.hidden)
    .map((p) => {
      const brand = nameOf(db.brands, p.brandId);
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        brand,
        category: nameOf(db.categories, p.categoryIds[0] ?? ""),
        categories: p.categoryIds.map((id) => nameOf(db.categories, id)),
        price: p.prices[view],
        soldOut: totalStock(p) <= 0,
        isNew: now - p.createdAt <= NEW_FOR_DAYS * 86_400_000,
        addedAt: p.createdAt,
        specs: p.specs.filter((s) => s.value.trim()),
        allPrices: preview ? { ...p.prices } : undefined,
        photos: (p.photos.length ? p.photos : ["/brand/vk-dark.png"]).map((src, i) => ({
          src,
          alt: `${brand} ${p.name}, photo ${i + 1}`,
        })),
      };
    });
  const usedCats = new Set(products.flatMap((p) => p.categories));
  const usedBrands = new Set(products.map((p) => p.brand));
  // Unisex, Men, Women and Premium Range always show, in that order. Other categories show once a watch uses them.
  const names = db.categories.map((c) => c.name);
  const core = CORE_CATEGORIES.filter((n) => names.includes(n));
  const others = names.filter((n) => !CORE_CATEGORIES.includes(n) && usedCats.has(n));
  return {
    categories: [...core, ...others],
    brands: db.brands.map((b) => b.name).filter((n) => usedBrands.has(n)).sort(),
    products,
  };
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatPrice = (n: number) => inr.format(n);

export type SortKey = "new" | "price-asc" | "price-desc" | "name";
export const SORTS: { key: SortKey; label: string }[] = [
  { key: "new", label: "Newest first" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
  { key: "name", label: "Name: A to Z" },
];

export interface Filters {
  q: string;
  category: string | null;
  brands: string[];
  hideSoldOut: boolean;
  sort: SortKey;
}

export const EMPTY_FILTERS: Filters = { q: "", category: null, brands: [], hideSoldOut: false, sort: "new" };

export function applyFilters(products: CatalogueProduct[], f: Filters): CatalogueProduct[] {
  const q = f.q.trim().toLowerCase();
  const list = products.filter(
    (p) =>
      (!f.category || p.categories.includes(f.category)) &&
      (f.brands.length === 0 || f.brands.includes(p.brand)) &&
      (!f.hideSoldOut || !p.soldOut) &&
      (!q || `${p.brand} ${p.name} ${p.code} ${p.category}`.toLowerCase().includes(q)),
  );
  const sorted = [...list].sort((a, b) => {
    switch (f.sort) {
      case "price-asc":
        return a.price - b.price;
      case "price-desc":
        return b.price - a.price;
      case "name":
        return `${a.brand} ${a.name}`.localeCompare(`${b.brand} ${b.name}`);
      default:
        return b.addedAt - a.addedAt;
    }
  });
  // Available watches first, sold out at the end.
  return sorted.sort((a, b) => Number(a.soldOut) - Number(b.soldOut));
}
