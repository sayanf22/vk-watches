"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, CircleHelp, LayoutGrid, ListChecks, LogOut, Search, SlidersHorizontal, X } from "lucide-react";
import {
  customerEndReason,
  customerSessionId,
  endCustomerSession,
  readGateNotice,
  refreshCustomerSession,
  rememberNext,
  serverSessionSnapshot,
  sessionSnapshot,
  setGateNotice,
  subscribeSession,
} from "@/lib/access";
import { useAdminSession } from "@/lib/admin/auth";
import { applyFilters, EMPTY_FILTERS, SORTS, useCatalogue, type Filters, type SortKey } from "@/lib/catalogue";
import { MAX_LIST, useList } from "@/lib/list";
import type { CatalogueProduct, CustomerSession } from "@/lib/types";
import { Monogram, Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";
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

  // Built on the server for this viewer's price type; polled every 60 s so "Sold out" and prices stay current.
  const { catalogue, expiresAt, ended, error: loadError, retry } = useCatalogue(session ? "customer" : admin ? "preview" : null);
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
  // Customers' lists are saved on the server per mobile number; the admin preview keeps its list in this browser.
  const list = useList(owner, !!session);

  // Nobody signed in (never entered a code, logged out by self or admin, or time ran out): back to the access page.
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

  // The server says this visit is over (logged out by VK Watches, or time ran out): reload the session,
  // which sends the page back to the access screen with the right notice.
  useEffect(() => {
    if (ended === undefined || !session) return;
    if (ended === "admin") setGateNotice("removed");
    else if (ended === "expired") setGateNotice("expired");
    void refreshCustomerSession();
  }, [ended, session]);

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

  const brand = filters.brands[0] ?? null;
  const shown = useMemo(() => (catalogue ? applyFilters(catalogue.products, filters) : []), [catalogue, filters]);
  const similar = useMemo(() => {
    if (!open || !catalogue) return [];
    return applyFilters(
      catalogue.products.filter((p) => p.brand === open.brand && p.id !== open.id),
      EMPTY_FILTERS,
    ).slice(0, 4);
  }, [open, catalogue]);

  // Brand tiles: cover photo of the brand's first available watch, and how many watches it has.
  const brandTiles = useMemo(() => {
    const out: { name: string; count: number; cover: string }[] = [];
    for (const name of catalogue?.brands ?? []) {
      const ps = catalogue!.products.filter((p) => p.brand === name);
      const pick = ps.find((p) => !p.soldOut) ?? ps[0];
      out.push({ name, count: ps.length, cover: pick.photos[0].src });
    }
    return out;
  }, [catalogue]);
  // Category counts follow the chosen brand.
  const catCount = (c: string | null) =>
    catalogue?.products.filter((p) => (!brand || p.brand === brand) && (!c || p.categories.includes(c))).length ?? 0;

  const hasSheetFilters = filters.hideSoldOut || filters.sort !== "new";
  const anyFilter = filters.brands.length > 0 || filters.category !== null || filters.q.trim() !== "" || filters.hideSoldOut;
  const listCount = list.items.filter((i) => catalogue?.products.some((p) => p.id === i.productId)).length;
  const clearAll = () => setFilters({ ...EMPTY_FILTERS, sort: filters.sort });

  if (!viewer) return <CatalogueLoading />;

  return (
    <div className="flex min-h-dvh flex-col bg-ink">
      {preview && (
        <div className="bg-sky text-ink">
          <div className="shell flex flex-wrap items-center justify-between gap-2 py-2 text-xs font-bold sm:text-sm">
            <span>Admin preview: you see all 3 prices inside each watch. Customers see only theirs.</span>
            <Link href="/vk-admin/home" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> Back to panel
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-line-dark bg-ink/95 backdrop-blur-md">
        <div className="shell flex h-14 items-center justify-between gap-2 sm:h-[4.5rem]">
          <Monogram className="w-10 sm:hidden" />
          <Wordmark className="hidden w-44 sm:block" />
          <div className="flex items-center gap-1.5 sm:gap-2">
            {session && <SessionTimer expiresAt={expiresAt ?? session.expiresAt} onExpire={expire} />}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="How it works"
              className="flex size-9 items-center justify-center rounded-full text-mist transition-colors hover:bg-ink-3 hover:text-paper sm:size-11"
            >
              <CircleHelp className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setListOpen(true)}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-paper px-3 text-sm font-bold text-ink transition-colors hover:bg-white sm:h-11 sm:gap-2 sm:px-4"
            >
              <ListChecks className="size-4" aria-hidden />
              <span className="hidden sm:inline">My list</span>
              <span
                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.7rem] font-extrabold ${listCount ? "bg-sky text-ink" : "bg-ink/10 text-ink"}`}
                aria-label={`${listCount} in list`}
              >
                {listCount}
              </span>
            </button>
            {session && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex size-9 items-center justify-center gap-2 rounded-full border border-line-dark text-sm font-bold text-paper transition-colors hover:border-mist/40 md:w-auto md:px-4 sm:size-11"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden md:inline">Log out</span>
                <span className="sr-only md:hidden">Log out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={`shell flex-1 pt-4 sm:pt-8 ${listCount ? "pb-24" : "pb-10"}`}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <p className="text-xs font-semibold text-mist sm:text-sm">Welcome, {viewer}</p>
            <h1 className="mt-0.5 font-display text-[1.35rem] leading-tight text-paper sm:mt-1 sm:text-4xl lg:text-[2.5rem]">{brand ?? "The collection"}</h1>
          </div>
          <p className="text-xs font-semibold text-mist sm:text-sm" aria-live="polite">
            {catalogue ? `${shown.length} ${shown.length === 1 ? "watch" : "watches"}${filters.category ? ` · ${filters.category}` : ""}` : loadError ? "" : "Loading…"}
          </p>
        </div>

        {/* Shop by brand */}
        {catalogue && (
          <section aria-label="Shop by brand" className="mt-4 sm:mt-6">
            <h2 className="mb-2 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-slate sm:mb-3 sm:text-xs">Shop by brand</h2>
            <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
              <ul className="flex w-max snap-x gap-2 sm:gap-3 lg:w-full lg:gap-4">
                <BrandTile active={!brand} onClick={() => setFilters({ ...filters, brands: [] })} label="All brands" sub={`${catalogue.products.length} watches`} icon />
                {brandTiles.map((b) => (
                  <BrandTile
                    key={b.name}
                    active={brand === b.name}
                    onClick={() => setFilters({ ...filters, brands: brand === b.name ? [] : [b.name] })}
                    label={b.name}
                    sub={`${b.count} ${b.count === 1 ? "watch" : "watches"}`}
                    cover={b.cover}
                  />
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Categories */}
        {catalogue && (
          <nav aria-label="Categories" className="-mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-8 sm:mt-5 sm:px-8 lg:mx-0 lg:px-0">
            <ul className="flex w-max gap-1.5 sm:gap-2">
              {[null, ...catalogue.categories].map((c) => {
                const active = filters.category === c;
                return (
                  <li key={c ?? "all"}>
                    <button
                      type="button"
                      onClick={() => setFilters({ ...filters, category: c })}
                      aria-pressed={active}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.82rem] font-bold transition-colors sm:h-11 sm:gap-2 sm:px-5 sm:text-sm ${
                        active ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2 text-paper hover:border-mist/40"
                      }`}
                    >
                      {c ?? "All"}
                      <span className="text-xs text-slate">{catCount(c)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {/* Toolbar */}
        <div className="mt-3 flex gap-2 sm:mt-4">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search watches</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[1.1rem] -translate-y-1/2 text-slate" aria-hidden />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value.slice(0, 60) })}
              placeholder="Search name or code"
              className="h-10 w-full rounded-full border border-line-dark bg-ink-2 pl-10 pr-10 text-[0.95rem] text-paper placeholder:text-slate focus:border-sky focus:outline-none sm:h-12 sm:pl-12 sm:text-base [&::-webkit-search-cancel-button]:hidden"
            />
            {filters.q && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setFilters({ ...filters, q: "" })}
                className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </label>
          <div className="hidden items-center gap-2 lg:flex">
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
                <span className={`absolute top-0.5 size-4 rounded-full transition-transform ${filters.hideSoldOut ? "translate-x-4.5 bg-paper" : "translate-x-0.5 bg-mist"}`} />
              </span>
              In stock only
            </button>
            <SortSelect value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} />
          </div>
          <button
            type="button"
            onClick={() => sheetRef.current?.showModal()}
            aria-label="Sort and filter"
            className="relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line-dark bg-ink-2 px-3.5 text-sm font-bold text-paper lg:hidden"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            {hasSheetFilters && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-sky" />}
          </button>
        </div>

        {(filters.brands.length > 0 || filters.hideSoldOut || filters.q) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {filters.q && <Chip onRemove={() => setFilters({ ...filters, q: "" })}>{`“${filters.q}”`}</Chip>}
            {brand && <Chip onRemove={() => setFilters({ ...filters, brands: [] })}>{brand}</Chip>}
            {filters.hideSoldOut && <Chip onRemove={() => setFilters({ ...filters, hideSoldOut: false })}>In stock only</Chip>}
            <button type="button" onClick={clearAll} className="px-2 text-sm font-bold text-sky hover:underline">
              Clear all
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 xl:gap-5">
          {!catalogue && !loadError && Array.from({ length: 10 }).map((_, i) => <ProductCardSkeleton key={i} />)}
          {shown.map((p, i) => (
            <ProductCard key={p.id} product={p} inList={list.has(p.id)} onOpen={openProduct} onToggleList={toggleList} eager={i < 10} />
          ))}
        </div>

        {!catalogue && loadError && (
          <div className="mt-2 rounded-[1.25rem] border border-line-dark bg-ink-2 px-6 py-12 text-center">
            <div role="alert">
              <p className="text-lg font-bold text-paper">Couldn&apos;t load the watches</p>
              <p className="mt-1 text-sm text-mist">Check the internet and try again.</p>
            </div>
            <button type="button" onClick={retry} className="mt-5 rounded-full bg-paper px-5 py-3 text-sm font-bold text-ink">
              Try again
            </button>
          </div>
        )}
        {catalogue && shown.length === 0 && (
          <div className="mt-2 rounded-[1.25rem] border border-line-dark bg-ink-2 px-6 py-12 text-center">
            <p className="text-lg font-bold text-paper">No watches here yet</p>
            <p className="mt-1 text-sm text-mist">Try another brand or category, or clear the filters.</p>
            {anyFilter && (
              <button type="button" onClick={clearAll} className="mt-5 rounded-full bg-paper px-5 py-3 text-sm font-bold text-ink">
                Clear filters
              </button>
            )}
          </div>
        )}
      </main>

      <SiteFooter />

      {/* Floating list bar */}
      {listCount > 0 && !listOpen && !open && (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-4 sm:bottom-4">
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="animate-rise pointer-events-auto inline-flex h-12 items-center gap-2.5 whitespace-nowrap rounded-full bg-paper pl-1.5 pr-5 text-[0.9rem] font-bold text-ink shadow-[0_18px_50px_-12px_rgba(0,0,0,0.8)] sm:h-14 sm:gap-3 sm:text-base"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-ink text-paper sm:size-10">{listCount}</span>
            <span className="hidden sm:inline">{listCount === 1 ? "watch" : "watches"} in your list</span>
            <span className="sm:hidden">in your list</span>
            <span className="text-slate">·</span>
            <span>View & send</span>
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4 sm:top-20" aria-live="polite">
          <span className="animate-rise rounded-full bg-sky px-4 py-2 text-sm font-bold text-ink shadow-lg">{toastMsg}</span>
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

      {/* Phone and tablet: sort + stock sheet */}
      <dialog
        ref={sheetRef}
        onClick={(e) => e.target === sheetRef.current && sheetRef.current?.close()}
        aria-label="Sort and filter"
        className="sheet-dialog mb-0 mt-auto max-h-[80dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] border-t border-line-dark bg-ink-2 p-0 text-paper backdrop:bg-black/70 sm:mx-auto sm:max-w-xl"
      >
        <div className="flex max-h-[80dvh] flex-col">
          <div className="flex items-center justify-between px-5 pb-1 pt-4">
            <h2 className="text-base font-extrabold">Sort and filter</h2>
            <button type="button" aria-label="Close" onClick={() => sheetRef.current?.close()} className="flex size-9 items-center justify-center rounded-full bg-ink-3">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pb-4 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate">Sort by</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {SORTS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={filters.sort === s.key}
                  onClick={() => setFilters({ ...filters, sort: s.key })}
                  className={`rounded-full border px-3.5 py-2 text-sm font-bold ${filters.sort === s.key ? "border-paper bg-paper text-ink" : "border-line-dark text-paper"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.hideSoldOut}
              onClick={() => setFilters({ ...filters, hideSoldOut: !filters.hideSoldOut })}
              className="mt-5 flex w-full items-center justify-between rounded-2xl bg-ink px-4 py-3 text-left text-sm font-bold"
            >
              In stock only
              <span className={`relative h-6 w-11 rounded-full transition-colors ${filters.hideSoldOut ? "bg-sky" : "bg-ink-3"}`}>
                <span className={`absolute top-1 size-4 rounded-full bg-paper transition-transform ${filters.hideSoldOut ? "translate-x-6" : "translate-x-1"}`} />
              </span>
            </button>
          </div>
          <div className="border-t border-line-dark p-3">
            <button type="button" onClick={() => sheetRef.current?.close()} className="h-12 w-full rounded-full bg-paper text-base font-bold text-ink">
              Show {shown.length} {shown.length === 1 ? "watch" : "watches"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

/** Shown while the visit is being checked (also the prerendered page before the app starts). */
export function CatalogueLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-ink px-6 text-paper">
      <Monogram className="w-14" />
      <span aria-hidden className="size-6 animate-spin rounded-full border-2 border-paper/25 border-t-paper" />
      <span className="text-sm font-semibold text-mist">Loading…</span>
    </div>
  );
}

function BrandTile({
  label,
  sub,
  cover,
  icon,
  active,
  onClick,
}: {
  label: string;
  sub: string;
  cover?: string;
  icon?: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li className="snap-start lg:min-w-0 lg:flex-1">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`group flex w-[8.25rem] items-center gap-2.5 rounded-2xl border p-1.5 pr-3 text-left transition-colors sm:w-48 sm:gap-3 sm:p-2 sm:pr-4 lg:w-full ${
          active ? "border-sky bg-sky/10" : "border-line-dark bg-ink-2 hover:border-mist/40"
        }`}
      >
        <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink-3 sm:size-14">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-110" draggable={false} />
          ) : icon ? (
            <LayoutGrid className="size-5 text-mist" aria-hidden />
          ) : null}
        </span>
        <span className="min-w-0">
          <span className={`block truncate text-[0.85rem] font-extrabold sm:text-base ${active ? "text-sky" : "text-paper"}`}>{label}</span>
          <span className="block truncate text-[0.7rem] font-semibold text-mist sm:text-xs">{sub}</span>
        </span>
      </button>
    </li>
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
    <span className="inline-flex items-center gap-1 rounded-full border border-line-dark bg-ink-2 py-0.5 pl-3 pr-0.5 text-[0.82rem] font-semibold text-paper sm:py-1 sm:text-sm">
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
