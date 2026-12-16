/**
 * SAMPLE DATA for the frontend phase only. Brand and model names are made up.
 * Photos are free Unsplash photos (Unsplash License) in public/demo/, sources in
 * demo-photo-credits.json. Real categories, brands, products, photos and stock
 * are added by staff in the Staff panel and stored in D1 (photos in R2).
 *
 * Shape mirrors the admin side: three prices per product and stock per warehouse.
 */
import type { CustomerType, ProductSpec } from "./types";

export interface MockProduct {
  id: string;
  code: string;
  name: string;
  brand: string;
  category: string;
  prices: Record<CustomerType, number>;
  /** Units per warehouse. Total 0 = sold out. */
  stock: Record<"wh1" | "wh2" | "wh3", number>;
  photos: number;
  daysAgo: number;
  specs: ProductSpec[];
}

export const MOCK_CATEGORIES = ["Men", "Women", "Unisex", "Smart"];
export const MOCK_BRANDS = ["Aurel", "Kairos", "Meridian", "Northline", "Vantage"];

const spec = (dial: string, strap: string, movement: string, water: string): ProductSpec[] => [
  { label: "Dial size", value: dial },
  { label: "Strap", value: strap },
  { label: "Movement", value: movement },
  { label: "Water resistance", value: water },
];

export const MOCK_PRODUCTS: MockProduct[] = [
  { id: "aurel-heritage-40", code: "VK-1021", name: "Heritage Diver 41", brand: "Aurel", category: "Men",
    prices: { wholesale: 6200, reseller: 7400, regular: 8999 }, stock: { wh1: 4, wh2: 2, wh3: 0 }, photos: 1, daysAgo: 2,
    specs: spec("41 mm", "Steel bracelet", "Automatic", "300 m") },
  { id: "aurel-petite-28", code: "VK-1034", name: "Petite 32", brand: "Aurel", category: "Women",
    prices: { wholesale: 3900, reseller: 4600, regular: 5499 }, stock: { wh1: 0, wh2: 5, wh3: 1 }, photos: 1, daysAgo: 5,
    specs: spec("32 mm", "Leather, white", "Quartz", "30 m") },
  { id: "northline-field-42", code: "VK-2210", name: "Field 42", brand: "Northline", category: "Men",
    prices: { wholesale: 5100, reseller: 6100, regular: 7299 }, stock: { wh1: 3, wh2: 0, wh3: 3 }, photos: 1, daysAgo: 9,
    specs: spec("42 mm", "Leather, tan", "Quartz", "50 m") },
  { id: "northline-dive-44", code: "VK-2218", name: "Ocean Chrono 44", brand: "Northline", category: "Men",
    prices: { wholesale: 8400, reseller: 9900, regular: 11999 }, stock: { wh1: 0, wh2: 0, wh3: 0 }, photos: 1, daysAgo: 20,
    specs: spec("44 mm", "Steel bracelet", "Quartz chronograph", "200 m") },
  { id: "kairos-quad-34", code: "VK-3102", name: "Emerald Quad", brand: "Kairos", category: "Unisex",
    prices: { wholesale: 4300, reseller: 5100, regular: 6199 }, stock: { wh1: 2, wh2: 2, wh3: 2 }, photos: 1, daysAgo: 1,
    specs: spec("26 x 32 mm", "Leather, black", "Quartz", "30 m") },
  { id: "kairos-luna-32", code: "VK-3115", name: "Luna 34", brand: "Kairos", category: "Women",
    prices: { wholesale: 4800, reseller: 5700, regular: 6899 }, stock: { wh1: 1, wh2: 0, wh3: 0 }, photos: 1, daysAgo: 12,
    specs: spec("34 mm", "Mesh, gold tone", "Quartz", "30 m") },
  { id: "meridian-pulse-s", code: "VK-4001", name: "Pulse S", brand: "Meridian", category: "Smart",
    prices: { wholesale: 2900, reseller: 3500, regular: 4299 }, stock: { wh1: 12, wh2: 8, wh3: 6 }, photos: 2, daysAgo: 3,
    specs: spec("1.8 in display", "Silicone, white", "Smart", "IP68") },
  { id: "meridian-pulse-pro", code: "VK-4009", name: "Pulse Pro", brand: "Meridian", category: "Smart",
    prices: { wholesale: 4600, reseller: 5400, regular: 6599 }, stock: { wh1: 0, wh2: 0, wh3: 0 }, photos: 1, daysAgo: 30,
    specs: spec("1.9 in display", "Silicone, black", "Smart", "IP68") },
  { id: "vantage-chrono-43", code: "VK-5120", name: "Panda Chrono 40", brand: "Vantage", category: "Men",
    prices: { wholesale: 7300, reseller: 8600, regular: 10499 }, stock: { wh1: 2, wh2: 1, wh3: 4 }, photos: 1, daysAgo: 6,
    specs: spec("40 mm", "Leather, brown", "Quartz chronograph", "100 m") },
  { id: "vantage-slim-39", code: "VK-5133", name: "Slim 39", brand: "Vantage", category: "Unisex",
    prices: { wholesale: 3600, reseller: 4300, regular: 5199 }, stock: { wh1: 5, wh2: 0, wh3: 0 }, photos: 1, daysAgo: 15,
    specs: spec("39 mm", "Steel bracelet", "Quartz", "30 m") },
  { id: "aurel-ivy-30", code: "VK-1047", name: "Ivy Crystal 34", brand: "Aurel", category: "Women",
    prices: { wholesale: 4100, reseller: 4900, regular: 5899 }, stock: { wh1: 0, wh2: 3, wh3: 0 }, photos: 1, daysAgo: 25,
    specs: spec("34 mm", "Steel bracelet, rose tone", "Quartz", "30 m") },
  { id: "northline-pilot-41", code: "VK-2231", name: "Pilot Chrono 43", brand: "Northline", category: "Men",
    prices: { wholesale: 5600, reseller: 6600, regular: 7999 }, stock: { wh1: 1, wh2: 1, wh3: 1 }, photos: 1, daysAgo: 40,
    specs: spec("43 mm", "Steel bracelet", "Quartz chronograph", "100 m") },
  { id: "kairos-atlas-40", code: "VK-3128", name: "Atlas 36", brand: "Kairos", category: "Men",
    prices: { wholesale: 6900, reseller: 8100, regular: 9799 }, stock: { wh1: 0, wh2: 0, wh3: 2 }, photos: 1, daysAgo: 8,
    specs: spec("36 mm", "Steel bracelet, two tone", "Automatic", "100 m") },
  { id: "meridian-band-2", code: "VK-4016", name: "Band 2", brand: "Meridian", category: "Smart",
    prices: { wholesale: 1900, reseller: 2300, regular: 2799 }, stock: { wh1: 20, wh2: 0, wh3: 9 }, photos: 1, daysAgo: 4,
    specs: spec("1.7 in display", "Silicone, mint", "Smart", "IP67") },
  { id: "vantage-rose-34", code: "VK-5141", name: "Rose 36", brand: "Vantage", category: "Women",
    prices: { wholesale: 4400, reseller: 5200, regular: 6299 }, stock: { wh1: 0, wh2: 0, wh3: 0 }, photos: 1, daysAgo: 18,
    specs: spec("36 mm", "Steel bracelet, rose tone", "Quartz", "30 m") },
  { id: "aurel-grand-42", code: "VK-1058", name: "Grand Chrono 42", brand: "Aurel", category: "Men",
    prices: { wholesale: 7800, reseller: 9200, regular: 11299 }, stock: { wh1: 2, wh2: 2, wh3: 0 }, photos: 1, daysAgo: 11,
    specs: spec("42 mm", "Leather, tan", "Quartz chronograph", "50 m") },
];
