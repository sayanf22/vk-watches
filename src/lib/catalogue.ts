/**
 * Catalogue service (customer site).
 *
 * GET /api/catalogue is built on the Worker from the session cookie: one price for
 * the customer's type and a sold-out flag, so a reseller's browser never receives
 * wholesale prices or stock counts. An admin gets the preview with all three prices.
 * The page polls every 60 s while visible; the server answers {same:true} cheaply
 * when nothing in the catalogue changed, and always sends the session's end time.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { setPublicSettings } from "./admin/db";
import type { Catalogue, CatalogueProduct, SiteSettings } from "./types";

export type CatalogueEnded = "admin" | "expired" | null;

export interface CatalogueState {
  catalogue: Catalogue | null;
  /** Latest session end time from the server (moves when the Super Admin adds time). */
  expiresAt: number | null;
  /** Set when the server says the viewer is no longer allowed in: why the session ended. */
  ended: CatalogueEnded | undefined;
  /** The first load failed (offline or server error); cleared by the next good answer. */
  error: boolean;
  /** Loads again now (the "Try again" button). */
  retry: () => void;
}

interface CatalogueResponse {
  same?: boolean;
  cs?: number;
  catalogue?: Catalogue;
  session?: { expiresAt: number } | null;
  settings?: SiteSettings;
  ended?: CatalogueEnded;
}

/** viewer: "customer" (own prices), "preview" (admin, all prices) or null (not signed in yet: no request). */
export function useCatalogue(viewer: "customer" | "preview" | null): CatalogueState {
  const [state, setState] = useState<Omit<CatalogueState, "retry">>({ catalogue: null, expiresAt: null, ended: undefined, error: false });
  const loadRef = useRef<(() => Promise<void>) | null>(null);
  const retry = useCallback(() => {
    setState((s) => (s.error ? { ...s, error: false } : s));
    void loadRef.current?.();
  }, []);

  useEffect(() => {
    if (!viewer) return;
    let cs: number | null = null;
    let stopped = false;
    // Only an empty screen shows the error; with watches on screen a failed poll just waits for the next one.
    const failed = () => setState((s) => (s.catalogue || s.error ? s : { ...s, error: true }));
    const load = async () => {
      try {
        const r = await fetch(`/api/catalogue${cs !== null ? `?cs=${cs}` : ""}`, { credentials: "same-origin", cache: "no-store" });
        const data = (await r.json().catch(() => ({}))) as CatalogueResponse;
        if (stopped) return;
        if (r.status === 401) {
          setState((s) => ({ ...s, ended: data.ended ?? null }));
          return;
        }
        if (!r.ok) return failed();
        if (data.settings) setPublicSettings(data.settings);
        const expiresAt = data.session?.expiresAt ?? null;
        if (data.same || !data.catalogue) {
          setState((s) => (s.expiresAt === expiresAt && !s.error ? s : { ...s, expiresAt, error: false }));
          return;
        }
        cs = data.cs ?? null;
        setState({ catalogue: data.catalogue, expiresAt, ended: undefined, error: false });
      } catch {
        // Offline: keep what is on screen and try again on the next poll.
        if (!stopped) failed();
      }
    };
    loadRef.current = load;
    void load();
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      if (loadRef.current === load) loadRef.current = null;
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [viewer]);

  return { ...state, retry };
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
