"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, CircleHelp, ListChecks, LogOut, Search, SlidersHorizontal, X } from "lucide-react";
import {
  customerEndReason,
  customerSessionId,
  endCustomerSession,
  readGateNotice,
  rememberNext,
  serverSessionSnapshot,
  sessionSnapshot,
  setGateNotice,
  subscribeSession,
} from "@/lib/access";
import { useAdminSession } from "@/lib/admin/auth";
import { housekeep, useDB } from "@/lib/admin/db";
import { applyFilters, buildCatalogue, EMPTY_FILTERS, SORTS, type Filters, type SortKey } from "@/lib/catalogue";
import { MAX_LIST, useList } from "@/lib/list";
import type { Catalogue, CatalogueProduct, CustomerSession } from "@/lib/types";
import { Monogram, Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { BrandMenu } from "./BrandMenu";
import { FilterPanel } from "./FilterPanel";
import { HowItWorksDialog } from "./HowItWorks";
import { ListDrawer } from "./ListDrawer";
import { ProductCard, ProductCardSkeleton } from "./ProductCard";
import { ProductDialog } from "./ProductDialog";
import { SessionTimer } from "./SessionTimer";

const HELP_SEEN = "vk.catalogue.help.seen";
const HELP_EVT = "vk:catalogue-help";

export function CatalogueApp() {
  const router = useRouter();
  const raw = useSyncExternalStore<string | null | undefined>(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const session = useMemo(() => (raw ? (JSON.parse(raw) as CustomerSession) : null), [raw]);
  const admin = useAdminSession();
  const preview = !session && !!admin;
  const viewer = session ? session.name : admin ? admin.name : null;

  const db = useDB();
  // Rebuilt whenever the data changes, so "Sold out" and prices update live.
  const catalogue = useMemo<Catalogue | null>(() => (db && viewer ? buildCatalogue(preview) : null), [db, viewer, preview]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  // ?p=CODE opens that watch (links shared on WhatsApp). Next.js keeps this in sync with pushState.
  const openCode = useSearchParams().get("p");
  const open = useMemo(() => catalogue?.products.find((p) => p.code === openCode) ?? null, [catalogue, openCode]);
  const [listOpen, setListOpen] = useState(false);
  const helpSeen = useSyncExternalStore(
    (cb) => {
      window.addEventListener(HELP_EVT, cb);
      return () => window.removeEventListener(HELP_EVT, cb);
    },
    () => localStorage.getItem(HELP_SEEN) === "1",
    () => true,
  );
  const [helpManual, setHelpManual] = useState(false);
  // First visit shows the guide once (not on top of a shared watch link).
  const helpOpen = helpManual || (!!session && !helpSeen && !openCode);
  const setHelpOpen = (v: boolean) => {
    if (!v) {
      localStorage.setItem(HELP_SEEN, "1");
      window.dispatchEvent(new Event(HELP_EVT));
    }
    setHelpManual(v);
  };
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);

  const owner = session ? customerSessionId() : admin ? `admin-${admin.sessionId}` : null;
  const list = useList(owner);

  // Nobody signed in (never approved, logged out by self or admin, or time ran out): back to the access page.
  useEffect(() => {
    if (raw !== null || admin !== null) return;
    if (!readGateNotice()) {
      const why = customerEndReason();
      if (why === "admin") setGateNotice("removed");
      else if (why === "expired") setGateNotice("expired");
    }
    rememberNext(window.location.pathname + window.location.search);
    router.replace("/");
  }, [raw, admin, router]);

  useEffect(() => {
    const id = setInterval(housekeep, 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const expire = useCallback(() => {
    setGateNotice("expired");
    endCustomerSession();
  }, []);

  const logout = () => {
    setGateNotice("signed-out");
    endCustomerSession();
  };

  // Product window + phone back button. The address bar shows ?p=CODE so the link can be shared.
  // Opened from the grid = a history entry, so the phone back button closes it.
  const pushedRef = useRef(false);
  const originRef = useRef<DOMRect | null>(null);
  const openProduct = useCallback((p: CatalogueProduct, from?: DOMRect) => {
    originRef.current = from ?? null;
    const url = `/catalogue?p=${encodeURIComponent(p.code)}`;
    if (new URLSearchParams(window.location.search).get("p")) history.replaceState(null, "", url);
    else {
      history.pushState(null, "", url);
      pushedRef.current = true;
    }
  }, []);
  const closeProduct = useCallback(() => {
    if (!new URLSearchParams(window.location.search).get("p")) return;
    if (pushedRef.current) {
      pushedRef.current = false;
      history.back();
    } else history.replaceState(null, "", "/catalogue");
  }, []);
  useEffect(() => {
    const onPop = () => {
      if (!new URLSearchParams(window.location.search).get("p")) pushedRef.current = false;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const toggleList = (p: CatalogueProduct) => {
    if (list.has(p.id)) {
      list.remove(p.id);
      setToastMsg(`${p.name} removed from your list`);
    } else if (list.add(p.id)) setToastMsg(`${p.name} added to your list`);
    else setToastMsg(`Your list is full (${MAX_LIST} watches)`);
  };

  const shown = useMemo(() => (catalogue ? applyFilters(catalogue.products, filters) : []), [catalogue, filters]);
  const similar = useMemo(() => {
    if (!open || !catalogue) return [];
    return applyFilters(
      catalogue.products.filter((p) => p.category === open.category && p.id !== open.id),
      EMPTY_FILTERS,
    ).slice(0, 4);
  }, [open, catalogue]);
  const brandCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of catalogue?.products ?? []) if (!filters.category || p.category === filters.category) c[p.brand] = (c[p.brand] ?? 0) + 1;
    return c;
  }, [catalogue, filters.category]);
  const catCount = (c: string | null) => catalogue?.products.filter((p) => !c || p.category === c).length ?? 0;

  const extraFilters = filters.brands.length + (filters.hideSoldOut ? 1 : 0);
  const anyFilter = extraFilters > 0 || filters.category !== null || filters.q.trim() !== "";
  const listCount = list.items.filter((i) => catalogue?.products.some((p) => p.id === i.productId)).length;

  if (!viewer) return <div className="min-h-dvh bg-ink" />;

  return (
    <div className="flex min-h-dvh flex-col bg-ink">
      {preview && (
        <div className="bg-sky text-ink">
          <div className="shell flex flex-wrap items-center justify-between gap-2 py-2 text-sm font-bold">
            <span>Admin preview: you see all 3 prices inside each watch. Customers see only theirs.</span>
            <Link href="/vk-admin/home" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> Back to panel
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-line-dark bg-ink/95 backdrop-blur-md">
        <div className="shell flex h-16 items-center justify-between gap-2 sm:h-[4.5rem]">
          <Monogram className="w-11 sm:hidden" />
          <Wordmark className="hidden w-44 sm:block" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            {session && <SessionTimer expiresAt={session.expiresAt} onExpire={expire} />}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="How it works"
              className="flex size-10 items-center justify-center rounded-full text-mist transition-colors hover:bg-ink-3 hover:text-paper sm:size-11"
            >
              <CircleHelp className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setListOpen(true)}
              className="relative inline-flex h-10 items-center gap-2 rounded-full bg-paper px-3.5 text-sm font-bold text-ink transition-colors hover:bg-white sm:h-11 sm:px-4"
            >
              <ListChecks className="size-4.5" aria-hidden />
              <span className="hidden sm:inline">My list</span>
              <span
                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.7rem] font-extrabold ${
                  listCount ? "bg-sky text-ink" : "bg-ink/10 text-ink"
                }`}
                aria-label={`${listCount} in list`}
              >
                {listCount}
              </span>
            </button>
            {session && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line-dark px-3 text-sm font-bold text-paper transition-colors hover:border-mist/40 sm:h-11 sm:px-4"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden md:inline">Log out</span>
                <span className="sr-only md:hidden">Log out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={`shell flex-1 pt-7 sm:pt-10 ${listCount ? "pb-28" : "pb-12"}`}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <p className="text-sm font-semibold text-mist">Welcome, {viewer}</p>
            <h1 className="mt-1 font-display text-[1.65rem] leading-tight text-paper sm:text-4xl lg:text-[2.6rem]">
              {filters.category ?? "The collection"}
            </h1>
          </div>
          <p className="text-sm font-semibold text-mist" aria-live="polite">
            {catalogue ? `${shown.length} ${shown.length === 1 ? "watch" : "watches"}` : "Loading…"}
          </p>
        </div>

        {/* Category tabs */}
        {catalogue && (
          <nav aria-label="Categories" className="-mx-5 mt-6 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
            <ul className="flex w-max gap-2">
              {[null, ...catalogue.categories].map((c) => {
                const active = filters.category === c;
                return (
                  <li key={c ?? "all"}>
                    <button
                      type="button"
                      onClick={() => setFilters({ ...filters, category: c, brands: [] })}
                      aria-pressed={active}
                      className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-bold transition-colors ${
                        active ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2 text-paper hover:border-mist/40"
                      }`}
                    >
                      {c ?? "All watches"}
                      <span className={`text-xs ${active ? "text-slate" : "text-slate"}`}>{catCount(c)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {/* Toolbar */}
        <div className="mt-4 flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search watches</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate" aria-hidden />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value.slice(0, 60) })}
              placeholder="Search name or code"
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
          {catalogue && (
            <div className="hidden items-center gap-2 lg:flex">
              <BrandMenu
                brands={catalogue.brands.filter((b) => brandCounts[b])}
                selected={filters.brands}
                counts={brandCounts}
                onChange={(brands) => setFilters({ ...filters, brands })}
              />
              <button
                type="button"
                role="switch"
                aria-checked={filters.hideSoldOut}
                onClick={() => setFilters({ ...filters, hideSoldOut: !filters.hideSoldOut })}
                className={`inline-flex h-12 items-center gap-2.5 rounded-full border px-5 text-sm font-bold transition-colors ${
                  filters.hideSoldOut ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2 text-paper hover:border-mist/40"
                }`}
              >
                <span className={`relative h-5 w-9 rounded-full transition-colors ${filters.hideSoldOut ? "bg-ink" : "bg-ink-3"}`}>
                  <span
                    className={`absolute top-0.5 size-4 rounded-full transition-transform ${
                      filters.hideSoldOut ? "translate-x-4.5 bg-paper" : "translate-x-0.5 bg-mist"
                    }`}
                  />
                </span>
                In stock only
              </button>
              <SortSelect value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} />
            </div>
          )}
          <button
            type="button"
            onClick={() => sheetRef.current?.showModal()}
            className="relative inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-line-dark bg-ink-2 px-4 text-sm font-bold text-paper lg:hidden"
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

        {(filters.brands.length > 0 || filters.hideSoldOut || filters.q) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {filters.q && <Chip onRemove={() => setFilters({ ...filters, q: "" })}>{`“${filters.q}”`}</Chip>}
            {filters.brands.map((b) => (
              <Chip key={b} onRemove={() => setFilters({ ...filters, brands: filters.brands.filter((x) => x !== b) })}>
                {b}
              </Chip>
            ))}
            {filters.hideSoldOut && <Chip onRemove={() => setFilters({ ...filters, hideSoldOut: false })}>In stock only</Chip>}
            <button
              type="button"
              onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort, category: filters.category })}
              className="px-2 text-sm font-bold text-sky hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 xl:gap-5">
          {!catalogue && Array.from({ length: 10 }).map((_, i) => <ProductCardSkeleton key={i} />)}
          {shown.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              inList={list.has(p.id)}
              onOpen={openProduct}
              onToggleList={toggleList}
              eager={i < 10}
            />
          ))}
        </div>

        {catalogue && shown.length === 0 && (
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
      </main>

      <SiteFooter />

      {/* Floating list bar */}
      {listCount > 0 && !listOpen && !open && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="animate-rise pointer-events-auto inline-flex h-14 items-center gap-3 whitespace-nowrap rounded-full bg-paper pl-2 pr-6 text-[0.95rem] font-bold text-ink shadow-[0_18px_50px_-12px_rgba(0,0,0,0.8)] sm:text-base"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-ink text-paper">{listCount}</span>
            <span className="hidden sm:inline">{listCount === 1 ? "watch" : "watches"} in your list</span>
            <span className="sm:hidden">in your list</span>
            <span className="text-slate">·</span>
            <span>View & send</span>
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4" aria-live="polite">
          <span className="animate-rise rounded-full bg-sky px-5 py-2.5 text-sm font-bold text-ink shadow-lg">{toastMsg}</span>
        </div>
      )}

      <ProductDialog
        product={open}
        originRef={originRef}
        similar={similar}
        customerName={viewer}
        inList={open ? list.has(open.id) : false}
        listQty={open ? list.qtyOf(open.id) : null}
        onAdd={(qty) => {
          if (!open) return false;
          const ok = list.add(open.id, qty);
          setToastMsg(ok ? `${open.name} added to your list` : `Your list is full (${MAX_LIST} watches)`);
          return ok;
        }}
        onRemove={() => open && list.remove(open.id)}
        onSetQty={(q) => open && list.setQty(open.id, q)}
        onClose={closeProduct}
        onOpen={openProduct}
      />

      <ListDrawer
        open={listOpen}
        onClose={() => setListOpen(false)}
        items={list.items}
        products={catalogue?.products ?? []}
        customerName={viewer}
        onSetQty={list.setQty}
        onRemove={list.remove}
        onClear={list.clear}
        onOpenProduct={(p) => {
          setListOpen(false);
          openProduct(p);
        }}
      />

      <HowItWorksDialog open={helpOpen} onClose={() => setHelpOpen(false)} />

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
                Show {shown.length} {shown.length === 1 ? "watch" : "watches"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function SortSelect({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  return (
    <label className="relative">
      <span className="sr-only">Sort by</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SortKey)}
        className="h-12 cursor-pointer appearance-none rounded-full border border-line-dark bg-ink-2 pl-5 pr-11 text-sm font-bold text-paper focus:border-sky focus:outline-none"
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
