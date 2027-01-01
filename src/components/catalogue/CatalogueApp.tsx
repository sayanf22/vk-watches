"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleHelp, LayoutGrid, ListChecks, LogOut, Search, SlidersHorizontal, X } from "lucide-react";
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
import { applyFilters, EMPTY_FILTERS, SORTS, useCatalogue, type Filters } from "@/lib/catalogue";
import { MAX_LIST, useList } from "@/lib/list";
import type { CatalogueProduct, CustomerSession } from "@/lib/types";
import { Monogram, Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { Segmented, SortMenu } from "./controls";
import { HowItWorksDialog } from "./HowItWorks";
import { ListDrawer } from "./ListDrawer";
import { ProductCard, ProductCardSkeleton } from "./ProductCard";
import { HeroSlider, type HeroAction } from "./HeroSlider";
import { ProductDialog } from "./ProductDialog";
import { SessionTimer } from "./SessionTimer";

const PREMIUM = "Premium Range";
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
  // The floating list bar stays out of the way while the hero is on screen.
  const [heroInView, setHeroInView] = useState(true);
  const heroRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHeroInView(e.isIntersecting), { rootMargin: "-40% 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const brandsRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLElement>(null);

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

  const scrollTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const pickBrand = (name: string | null) => {
    setFilters({ ...filters, brands: name ? [name] : [] });
    if (name) requestAnimationFrame(() => scrollTo(gridRef.current));
  };
  const heroAction = (a: HeroAction) => {
    if (a === "premium") setFilters({ ...filters, category: PREMIUM });
    scrollTo(a === "brands" ? brandsRef.current ?? gridRef.current : gridRef.current);
  };

  const hasSheetFilters = filters.hideSoldOut || filters.sort !== "new";
  const anyFilter = filters.brands.length > 0 || filters.category !== null || filters.q.trim() !== "" || filters.hideSoldOut;
  const listCount = list.items.filter((i) => catalogue?.products.some((p) => p.id === i.productId)).length;
  const clearAll = () => setFilters({ ...EMPTY_FILTERS, sort: filters.sort });

  if (!viewer) return <CatalogueLoading />;

  return (
    <div className="vk-customer vk-page flex min-h-dvh flex-col bg-ink">
      {preview && (
        <div className="bg-gradient-to-r from-[#1c47c4] via-[#2456e0] to-[#1c47c4] text-white">
          <div className="shell flex flex-wrap items-center justify-between gap-2 py-2 text-xs font-bold sm:text-sm">
            <span>Admin preview: you see all 3 prices inside each watch. Customers see only theirs.</span>
            <Link href="/vk-admin/home" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> Back to panel
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-ink/75 backdrop-blur-xl">
        <div className="shell flex h-14 items-center justify-between gap-2 sm:h-[4.5rem]">
          <div className="flex min-w-0 items-center gap-5">
            <Monogram className="w-10 sm:hidden" />
            <Wordmark className="hidden w-44 sm:block" />
            <span className="hidden truncate border-l border-line-dark pl-5 text-sm font-semibold text-mist lg:block">Welcome, {viewer}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {session && <SessionTimer expiresAt={expiresAt ?? session.expiresAt} onExpire={expire} />}
            <button type="button" onClick={() => setHelpOpen(true)} aria-label="How it works" className="btn btn-ghost size-9 sm:size-11">
              <CircleHelp className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => setListOpen(true)} className="btn btn-light h-9 gap-1.5 px-3 text-sm sm:h-11 sm:gap-2 sm:px-4">
              <ListChecks className="size-4" aria-hidden />
              <span className="hidden sm:inline">My list</span>
              <span
                key={listCount}
                className={`bump flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.7rem] font-extrabold ${listCount ? "bg-royal text-white" : "bg-ink/10 text-ink"}`}
                aria-label={`${listCount} in list`}
              >
                {listCount}
              </span>
            </button>
            {session && (
              <button type="button" onClick={logout} className="btn btn-ghost size-9 text-sm sm:size-11 md:w-auto md:px-4">
                <LogOut className="size-4" aria-hidden />
                <span className="hidden md:inline">Log out</span>
                <span className="sr-only md:hidden">Log out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <h1 className="sr-only">VK Watches catalogue</h1>
      <div ref={heroRef}>
        <HeroSlider onAction={heroAction} premiumAvailable={catCount(PREMIUM) > 0} />
      </div>

      <main className={`shell flex-1 ${listCount ? "pb-28" : "pb-14"}`}>
        {/* Shop by brand */}
        {catalogue && brandTiles.length > 0 && (
          <section ref={brandsRef} aria-labelledby="brands-title" className="scroll-mt-24 pt-14 sm:pt-20 lg:pt-24">
            <SectionHead id="brands-title" kicker="Shop by brand" title="Brands" note={`${brandTiles.length} ${brandTiles.length === 1 ? "brand" : "brands"}`} />
            <div className="no-scrollbar -mx-5 mt-4 overflow-x-auto px-5 pb-2 pt-3 sm:-mx-8 sm:mt-5 sm:px-8 lg:mx-0 lg:overflow-visible lg:px-0">
              <ul className="flex w-max snap-x snap-mandatory gap-3 sm:gap-4 lg:grid lg:w-full lg:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] lg:gap-5">
                <BrandTile active={!brand} onClick={() => pickBrand(null)} label="All brands" sub={`${catalogue.products.length} watches`} />
                {brandTiles.map((b) => (
                  <BrandTile
                    key={b.name}
                    active={brand === b.name}
                    onClick={() => pickBrand(brand === b.name ? null : b.name)}
                    label={b.name}
                    sub={`${b.count} ${b.count === 1 ? "watch" : "watches"}`}
                    cover={b.cover}
                  />
                ))}
              </ul>
            </div>
          </section>
        )}

        <section ref={gridRef} aria-labelledby="grid-title" className="scroll-mt-20 pt-14 sm:pt-20 lg:pt-24">
          <SectionHead
            id="grid-title"
            kicker={brand ? "Brand" : filters.category ?? "All watches"}
            title={brand ?? "The collection"}
            note={catalogue ? `${shown.length} ${shown.length === 1 ? "watch" : "watches"}` : loadError ? "" : "Loading…"}
          />

        {/* Categories */}
        {catalogue && (
          <div className="mt-4 sm:mt-6">
            <Segmented
              label="Categories"
              value={filters.category}
              onChange={(category) => setFilters({ ...filters, category })}
              items={[null, ...catalogue.categories].map((c) => ({ key: c, label: c ?? "All", count: catCount(c) }))}
            />
          </div>
        )}

        {/* Toolbar */}
        <div className="relative z-10 mt-3 flex gap-2 sm:mt-4 sm:gap-3">
          <label className="group relative min-w-0 flex-1">
            <span className="sr-only">Search watches</span>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 z-[1] size-[1.1rem] -translate-y-1/2 text-slate transition-[color,scale] duration-300 group-focus-within:scale-110 group-focus-within:text-royal-text"
              aria-hidden
            />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value.slice(0, 60) })}
              placeholder="Search name or code"
              className="field h-11 w-full rounded-full pl-11 pr-11 text-[0.95rem] text-white placeholder:text-slate sm:h-12 sm:pl-12 sm:text-base [&::-webkit-search-cancel-button]:hidden"
            />
            {filters.q && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setFilters({ ...filters, q: "" })}
                className="bump absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-royal"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </label>
          <div className="hidden items-center gap-3 lg:flex">
            <button
              type="button"
              role="switch"
              aria-checked={filters.hideSoldOut}
              onClick={() => setFilters({ ...filters, hideSoldOut: !filters.hideSoldOut })}
              className="btn btn-ghost h-12 gap-3 pl-5 pr-3 text-sm"
            >
              In stock only
              <span className="sw" aria-hidden />
            </button>
            <SortMenu value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} />
          </div>
          <div className="relative shrink-0 lg:hidden">
            <button type="button" onClick={() => sheetRef.current?.showModal()} aria-label="Sort and filter" className="btn btn-ghost size-11 sm:size-12">
              <SlidersHorizontal className="size-[1.15rem]" aria-hidden />
            </button>
            {hasSheetFilters && <span className="bump pointer-events-none absolute -right-0.5 -top-0.5 size-3 rounded-full bg-[#3d72f6] ring-2 ring-black" />}
          </div>
        </div>

        {(filters.brands.length > 0 || filters.hideSoldOut || filters.q) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {filters.q && <Chip onRemove={() => setFilters({ ...filters, q: "" })}>{`“${filters.q}”`}</Chip>}
            {brand && <Chip onRemove={() => setFilters({ ...filters, brands: [] })}>{brand}</Chip>}
            {filters.hideSoldOut && <Chip onRemove={() => setFilters({ ...filters, hideSoldOut: false })}>In stock only</Chip>}
            <button type="button" onClick={clearAll} className="px-2 text-sm font-bold text-royal-text hover:underline">
              Clear all
            </button>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 sm:mt-7 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-9 lg:grid-cols-4 xl:grid-cols-5">
          {!catalogue && !loadError && Array.from({ length: 10 }).map((_, i) => <ProductCardSkeleton key={i} />)}
          {shown.map((p, i) => (
            <ProductCard key={p.id} product={p} inList={list.has(p.id)} onOpen={openProduct} onToggleList={toggleList} eager={i < 10} />
          ))}
        </div>

        {!catalogue && loadError && (
          <div className="animate-rise mt-5 rounded-[1.5rem] border border-white/[0.08] bg-white/[0.03] px-6 py-14 text-center">
            <div role="alert">
              <p className="text-lg font-bold text-paper">Couldn&apos;t load the watches</p>
              <p className="mt-1 text-sm text-mist">Check the internet and try again.</p>
            </div>
            <button type="button" onClick={retry} className="btn btn-light mt-5 h-12 px-6 text-sm">
              Try again
            </button>
          </div>
        )}
        {catalogue && shown.length === 0 && (
          <div className="animate-rise mt-5 rounded-[1.5rem] border border-white/[0.08] bg-white/[0.03] px-6 py-14 text-center">
            <p className="text-lg font-bold text-paper">No watches here yet</p>
            <p className="mt-1 text-sm text-mist">Try another brand or category, or clear the filters.</p>
            {anyFilter && (
              <button type="button" onClick={clearAll} className="btn btn-primary mt-5 h-12 px-6 text-sm">
                Clear filters
              </button>
            )}
          </div>
        )}
        </section>
      </main>

      <SiteFooter />

      {/* Floating list bar */}
      {listCount > 0 && !listOpen && !open && !heroInView && (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-4 sm:bottom-5">
          <div className="animate-rise pointer-events-auto rounded-full">
            <button type="button" onClick={() => setListOpen(true)} className="group btn btn-primary h-14 gap-2.5 pl-2 pr-2 text-[0.9rem] sm:h-16 sm:gap-3 sm:text-base">
              <span key={listCount} className="bump flex size-10 items-center justify-center rounded-full bg-white text-royal sm:size-11">
                {listCount}
              </span>
              <span className="hidden sm:inline">{listCount === 1 ? "watch" : "watches"} in your list</span>
              <span className="sm:hidden">in your list</span>
              <span className="text-white/50">·</span>
              <span>View &amp; send</span>
              <span className="arrow-chip size-10 bg-white/15 sm:size-11" aria-hidden>
                <ArrowRight className="size-[1.1rem]" />
                <ArrowRight className="size-[1.1rem]" />
              </span>
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4 sm:top-20" aria-live="polite">
          <span
            key={toastMsg}
            className="animate-rise inline-flex items-center gap-2.5 rounded-full bg-[#0b1020]/95 py-2 pl-2 pr-5 text-sm font-bold text-white shadow-[0_20px_50px_-20px_rgba(61,114,246,0.9)] ring-1 ring-white/15 backdrop-blur-md"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-royal">
              <Check className="bump size-4" strokeWidth={3} aria-hidden />
            </span>
            {toastMsg}
          </span>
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
        className="cx-sheet vk-customer mb-0 mt-auto max-h-[86dvh] w-full max-w-none overflow-hidden rounded-t-[2rem] border-t border-white/10 bg-ink-2 p-0 text-paper sm:mx-auto sm:max-w-xl"
      >
        <div className="flex max-h-[86dvh] flex-col">
          <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/20" />
          <div className="flex items-center justify-between px-5 pb-1 pt-3">
            <h2 className="text-lg font-extrabold">Sort and filter</h2>
            <button type="button" aria-label="Close" onClick={() => sheetRef.current?.close()} className="btn btn-ghost size-10">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="no-scrollbar overflow-y-auto px-5 pb-4 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-slate">Sort by</h3>
            <div className="mt-2 flex flex-col gap-1">
              {SORTS.map((s) => {
                const on = filters.sort === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilters({ ...filters, sort: s.key })}
                    className={`btn h-12 justify-between px-5 text-sm ${on ? "btn-primary" : "text-mist"}`}
                  >
                    {s.label}
                    {on && <Check className="bump size-4" strokeWidth={3} aria-hidden />}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.hideSoldOut}
              onClick={() => setFilters({ ...filters, hideSoldOut: !filters.hideSoldOut })}
              className="btn btn-ghost mt-4 h-14 w-full justify-between pl-5 pr-4 text-sm"
            >
              In stock only
              <span className="sw" aria-hidden />
            </button>
          </div>
          <div className="border-t border-white/[0.08] p-3">
            <button type="button" onClick={() => sheetRef.current?.close()} className="btn btn-primary h-13 w-full text-base">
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
    <div role="status" aria-live="polite" className="vk-customer vk-page flex min-h-dvh flex-col items-center justify-center gap-6 bg-ink px-6 text-paper">
      <Monogram className="w-14" />
      <span aria-hidden className="size-8 animate-spin rounded-full border-2 border-white/10 border-t-[#3d72f6]" />
      <span className="text-sm font-semibold text-mist">Loading…</span>
    </div>
  );
}

function SectionHead({ id, kicker, title, note }: { id: string; kicker: string; title: string; note?: string }) {
  return (
    <div className="reveal flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="kicker text-[0.68rem] font-bold uppercase tracking-[0.24em] text-royal-text sm:text-xs">{kicker}</p>
        <h2 id={id} className="mt-2.5 break-words font-display text-[1.4rem] uppercase leading-tight text-white min-[400px]:text-[1.55rem] sm:mt-3 sm:text-[2.3rem] lg:text-[2.8rem]">
          {title}
        </h2>
      </div>
      {note !== undefined && (
        <p key={note} className="animate-rise shrink-0 rounded-full bg-white/[0.06] px-3.5 py-1.5 text-xs font-bold text-mist sm:text-sm" aria-live="polite">
          {note}
        </p>
      )}
    </div>
  );
}

function BrandTile({
  label,
  sub,
  cover,
  active,
  onClick,
}: {
  label: string;
  sub: string;
  cover?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li className="reveal w-[9rem] shrink-0 snap-start sm:w-[11.5rem] lg:w-auto">
      <button type="button" onClick={onClick} aria-pressed={active} className="group block w-full text-left">
        <span className="tile relative flex aspect-square items-center justify-center overflow-hidden rounded-[1.25rem] sm:rounded-[1.5rem]">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-110" draggable={false} loading="lazy" />
          ) : (
            <span className="flex size-full items-center justify-center bg-gradient-to-br from-[#1a3a9e] via-[#0b1a52] to-[#050a1e]">
              <LayoutGrid className="size-9 text-white" strokeWidth={1.75} aria-hidden />
            </span>
          )}
          {active && (
            <span className="bump absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[#3d72f6] text-white shadow-lg" aria-hidden>
              <Check className="size-4" strokeWidth={3} />
            </span>
          )}
        </span>
        <span className="mt-3 flex flex-col px-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
          <span className={`truncate text-[0.95rem] font-extrabold transition-colors duration-300 sm:text-base ${active ? "text-royal-text" : "text-white"}`}>{label}</span>
          <span className="shrink-0 text-xs font-semibold text-slate">{sub}</span>
        </span>
      </button>
    </li>
  );
}

function Chip({ children, onRemove }: { children: string; onRemove: () => void }) {
  return (
    <span className="bump inline-flex items-center gap-1 rounded-full bg-[#0f1830] py-0.5 pl-3 pr-0.5 text-[0.82rem] font-semibold text-white ring-1 ring-[#3d72f6]/40 sm:py-1 sm:text-sm">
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
