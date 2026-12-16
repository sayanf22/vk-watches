/**
 * Catalogue service.
 *
 * FRONTEND PHASE: builds the customer view from sample data in the browser.
 * BACKEND PHASE: replaced by GET /api/catalogue. The Worker reads the price view
 * from the session cookie and returns only that price and a sold-out flag, so a
 * reseller's browser never receives wholesale prices or stock counts.
 */
import { mockPriceView } from "./access";
import { MOCK_BRANDS, MOCK_CATEGORIES, MOCK_PRODUCTS } from "./mock-products";
import type { Catalogue, CatalogueProduct } from "./types";

const DAY = 86_400_000;
const NEW_FOR_DAYS = 7;

export async function getCatalogue(): Promise<Catalogue> {
  await new Promise((r) => setTimeout(r, 350));
  const view = mockPriceView();
  const now = Date.now();
  const products: CatalogueProduct[] = MOCK_PRODUCTS.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    brand: p.brand,
    category: p.category,
    price: p.prices[view],
    soldOut: p.stock.wh1 + p.stock.wh2 + p.stock.wh3 === 0,
    isNew: p.daysAgo <= NEW_FOR_DAYS,
    addedAt: now - p.daysAgo * DAY,
    specs: p.specs,
    photos: Array.from({ length: p.photos }, (_, i) => ({
      src: `/demo/${p.id}-${i + 1}.webp`,
      alt: `${p.brand} ${p.name}, photo ${i + 1}`,
    })),
  }));
  return { categories: MOCK_CATEGORIES, brands: MOCK_BRANDS, products };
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
      (!f.category || p.category === f.category) &&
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
