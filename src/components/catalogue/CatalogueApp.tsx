"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, Search, SlidersHorizontal, X } from "lucide-react";
import {
  customerEndReason,
  endCustomerSession,
  readGateNotice,
  serverSessionSnapshot,
  sessionSnapshot,
  setGateNotice,
  subscribeSession,
} from "@/lib/access";
import { housekeep, useDB } from "@/lib/admin/db";
import { applyFilters, buildCatalogue, EMPTY_FILTERS, SORTS, type Filters, type SortKey } from "@/lib/catalogue";
import type { Catalogue, CatalogueProduct, CustomerSession } from "@/lib/types";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { FilterPanel } from "./FilterPanel";
import { ProductCard, ProductCardSkeleton } from "./ProductCard";
import { ProductDialog } from "./ProductDialog";
import { SessionTimer } from "./SessionTimer";

export function CatalogueApp() {
  const router = useRouter();
  const raw = useSyncExternalStore<string | null | undefined>(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const session = useMemo(() => (raw ? (JSON.parse(raw) as CustomerSession) : null), [raw]);

  const db = useDB();
  // Rebuilt whenever the data changes, so "Sold out" updates live after a sale.
  const catalogue = useMemo<Catalogue | null>(() => (db && session ? buildCatalogue() : null), [db, session]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = useMemo(() => catalogue?.products.find((p) => p.id === openId) ?? null, [catalogue, openId]);
  const sheetRef = useRef<HTMLDialogElement>(null);

  // No session (never approved, logged out by self or admin, or 2 hours passed): back to the access page.
  useEffect(() => {
    if (raw !== null) return;
    if (!readGateNotice()) {
      const why = customerEndReason();
      if (why === "admin") setGateNotice("removed");
      else if (why === "expired") setGateNotice("expired");
    }
    router.replace("/");
  }, [raw, router]);

  useEffect(() => {
    const id = setInterval(housekeep, 5000);
    return () => clearInterval(id);
  }, []);

  const expire = useCallback(() => {
    setGateNotice("expired");
    endCustomerSession();
  }, []);

  const logout = () => {
    setGateNotice("signed-out");
    endCustomerSession();
  };

  // Product window and the phone's back button: back closes the window instead of leaving.
  const openProduct = useCallback((p: CatalogueProduct) => {
    setOpenId((cur) => {
      if (!cur) history.pushState({ vkProduct: true }, "");
      return p.id;
    });
  }, []);
  const closeProduct = useCallback(() => {
    if (history.state?.vkProduct) history.back();
    else setOpenId(null);
  }, []);
  useEffect(() => {
    const onPop = () => setOpenId(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const list = useMemo(() => (catalogue ? applyFilters(catalogue.products, filters) : []), [catalogue, filters]);
  const similar = useMemo(() => {
    if (!open || !catalogue) return [];
    return applyFilters(
      catalogue.products.filter((p) => p.category === open.category && p.id !== open.id),
      EMPTY_FILTERS,
    ).slice(0, 4);
  }, [open, catalogue]);

  const extraFilters = filters.brands.length + (filters.hideSoldOut ? 1 : 0);
  const anyFilter = extraFilters > 0 || filters.category !== null || filters.q.trim() !== "";

  if (!session) return <div className="min-h-dvh bg-ink" />;

  return (
    <div className="flex min-h-dvh flex-col bg-ink">
      <header className="sticky top-0 z-30 border-b border-line-dark bg-ink">
        <div className="shell flex h-16 items-center justify-between gap-3 sm:h-[4.5rem]">
          <Wordmark className="w-32 sm:w-44" />
          <div className="flex items-center gap-2">
            <SessionTimer expiresAt={session.expiresAt} onExpire={expire} />
            <span className="hidden max-w-48 truncate px-2 text-sm font-semibold text-paper md:inline">
              {session.name}
            </span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-full border border-line-dark px-3 py-2 text-sm font-bold text-paper transition-colors hover:border-mist/40 sm:px-4"
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">Log out</span>
              <span className="sr-only sm:hidden">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="shell flex-1 pb-12 pt-6 sm:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <h1 className="font-display text-2xl text-paper sm:text-3xl lg:text-4xl">Collection</h1>
            <p className="mt-2 text-sm font-semibold text-mist sm:text-base">
              {catalogue ? `${list.length} ${list.length === 1 ? "watch" : "watches"}` : "Loading…"}
              {filters.category ? ` in ${filters.category}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[16.5rem_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[1.5rem] border border-line-dark bg-ink-2 p-3 py-5">
              {catalogue ? (
                <FilterPanel catalogue={catalogue} filters={filters} onChange={setFilters} />
              ) : (
                <div className="h-96" />
              )}
            </div>
          </aside>

          <div className="min-w-0">
            <div className="flex gap-2">
              <label className="relative flex-1">
                <span className="sr-only">Search watches</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate" aria-hidden />
                <input
                  type="search"
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value.slice(0, 60) })}
                  placeholder="Search watches or code"
                  className="h-12 w-full rounded-full border border-line-dark bg-ink-2 pl-12 pr-11 text-base text-paper placeholder:text-slate focus:border-sky focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {filters.q && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setFilters({ ...filters, q: "" })}
                    className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </label>
              <SortSelect value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} className="hidden lg:block" />
              <button
                type="button"
                onClick={() => sheetRef.current?.showModal()}
                className="relative inline-flex h-12 items-center gap-2 rounded-full border border-line-dark bg-ink-2 px-4 text-sm font-bold text-paper lg:hidden"
              >
                <SlidersHorizontal className="size-4" aria-hidden />
                <span className="hidden min-[370px]:inline">Filters</span>
                {extraFilters > 0 && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-sky text-[0.7rem] font-extrabold text-ink">
                    {extraFilters}
                  </span>
                )}
              </button>
            </div>

            {catalogue && (
              <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:hidden">
                {[null, ...catalogue.categories].map((c) => {
                  const active = filters.category === c;
                  return (
                    <button
                      key={c ?? "all"}
                      type="button"
                      onClick={() => setFilters({ ...filters, category: c })}
                      aria-pressed={active}
                      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition-colors ${
                        active ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2 text-paper"
                      }`}
                    >
                      {c ?? "All"}
                    </button>
                  );
                })}
              </div>
            )}

            {(filters.brands.length > 0 || filters.hideSoldOut) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {filters.brands.map((b) => (
                  <Chip key={b} onRemove={() => setFilters({ ...filters, brands: filters.brands.filter((x) => x !== b) })}>
                    {b}
                  </Chip>
                ))}
                {filters.hideSoldOut && (
                  <Chip onRemove={() => setFilters({ ...filters, hideSoldOut: false })}>Hiding sold out</Chip>
                )}
                <button
                  type="button"
                  onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}
                  className="px-2 text-sm font-bold text-sky hover:underline"
                >
                  Clear all
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {!catalogue &&
                Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)}
              {list.map((p, i) => (
                <ProductCard key={p.id} product={p} onOpen={openProduct} eager={i < 6} />
              ))}
            </div>

            {catalogue && list.length === 0 && (
              <div className="mt-2 rounded-[1.5rem] border border-line-dark bg-ink-2 px-6 py-14 text-center">
                <p className="text-lg font-bold text-paper">No watches match</p>
                <p className="mt-1 text-sm text-mist">Try another search or clear the filters.</p>
                {anyFilter && (
                  <button
                    type="button"
                    onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}
                    className="mt-5 rounded-full bg-paper px-5 py-3 text-sm font-bold text-ink"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />

      <ProductDialog product={open} similar={similar} onClose={closeProduct} onOpen={openProduct} />

      {/* Phone and tablet filter sheet */}
      <dialog
        ref={sheetRef}
        onClick={(e) => e.target === sheetRef.current && sheetRef.current?.close()}
        aria-label="Filters"
        className="sheet-dialog mb-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-[2rem] border-t border-line-dark bg-ink-2 p-0 text-paper backdrop:bg-black/70 sm:mx-auto sm:max-w-xl"
      >
        {catalogue && (
          <div className="flex max-h-[88dvh] flex-col">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <h2 className="text-lg font-extrabold">Filters</h2>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => sheetRef.current?.close()}
                className="flex size-10 items-center justify-center rounded-full bg-ink-3"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="overflow-y-auto px-2 pb-4">
              <div className="px-3 pb-6 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate">Sort by</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SORTS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-pressed={filters.sort === s.key}
                      onClick={() => setFilters({ ...filters, sort: s.key })}
                      className={`rounded-full border px-4 py-2 text-sm font-bold ${
                        filters.sort === s.key ? "border-paper bg-paper text-ink" : "border-line-dark text-paper"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <FilterPanel catalogue={catalogue} filters={filters} onChange={setFilters} showCategories={false} />
            </div>
            <div className="border-t border-line-dark p-4">
              <button
                type="button"
                onClick={() => sheetRef.current?.close()}
                className="w-full rounded-full bg-paper px-6 py-4 text-base font-bold text-ink"
              >
                Show {list.length} {list.length === 1 ? "watch" : "watches"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function SortSelect({
  value,
  onChange,
  className = "",
}: {
  value: SortKey;
  onChange: (v: SortKey) => void;
  className?: string;
}) {
  return (
    <label className={`relative ${className}`}>
      <span className="sr-only">Sort by</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SortKey)}
        className="h-12 appearance-none rounded-full border border-line-dark bg-ink-2 pl-5 pr-11 text-sm font-bold text-paper focus:border-sky focus:outline-none"
      >
        {SORTS.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-mist" aria-hidden />
    </label>
  );
}

function Chip({ children, onRemove }: { children: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line-dark bg-ink-2 py-1 pl-3.5 pr-1 text-sm font-semibold text-paper">
      {children}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter: ${children}`}
        className="flex size-7 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}
