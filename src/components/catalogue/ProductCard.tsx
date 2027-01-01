"use client";

import { Check, Plus } from "lucide-react";
import { formatPrice } from "@/lib/catalogue";
import type { CatalogueProduct } from "@/lib/types";
import { ProductPhoto } from "./ProductPhoto";

/**
 * Product card: full-bleed square photo (second photo on hover), brand, name,
 * code, two key details, price and an "add to list" button.
 */
export function ProductCard({
  product,
  inList,
  onOpen,
  onToggleList,
  eager = false,
}: {
  product: CatalogueProduct;
  inList: boolean;
  onOpen: (p: CatalogueProduct, from?: DOMRect) => void;
  onToggleList: (p: CatalogueProduct) => void;
  eager?: boolean;
}) {
  const p = product;
  const details = p.specs
    .filter((s) => s.label === "Dial size" || s.label === "Strap")
    .map((s) => s.value)
    .join(" · ");
  const second = p.photos[1];

  return (
    <article data-product-id={p.id} data-in-list={inList} className="card reveal group relative flex flex-col overflow-hidden rounded-[1.1rem] sm:rounded-[1.4rem]">
      <button
        type="button"
        onClick={(e) => onOpen(p, e.currentTarget.querySelector("[data-card-photo]")?.getBoundingClientRect())}
        className="flex flex-1 flex-col text-left"
        aria-label={`${p.brand} ${p.name}${p.soldOut ? ", sold out" : ""}`}
      >
        <div data-card-photo className="relative aspect-square w-full overflow-hidden rounded-[1.1rem] sm:rounded-[1.4rem]">
          <ProductPhoto
            photo={p.photos[0]}
            dim={p.soldOut}
            eager={eager}
            className="absolute inset-0 size-full transition-[transform,opacity] duration-700 ease-out group-hover:scale-[1.08]"
          />
          {second && !p.soldOut && (
            <ProductPhoto
              photo={second}
              className="absolute inset-0 size-full scale-[1.08] opacity-0 transition-[transform,opacity] duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
            />
          )}
          {p.soldOut ? (
            <span className="absolute left-2 top-2 rounded-full bg-ink/85 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.14em] text-white ring-1 ring-white/20 sm:left-3 sm:top-3 sm:text-[0.66rem]">
              Sold out
            </span>
          ) : p.isNew ? (
            <span className="absolute left-2 top-2 rounded-full bg-gradient-to-b from-[#3d72f6] to-[#1c47c4] px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.14em] text-white shadow-[0_8px_20px_-8px_rgba(61,114,246,1)] sm:left-3 sm:top-3 sm:text-[0.66rem]">
              New
            </span>
          ) : null}
          {p.photos.length > 1 && (
            <span className="absolute bottom-2 left-2 hidden rounded-full bg-ink/75 px-2.5 py-0.5 text-[0.68rem] font-bold text-white backdrop-blur-sm sm:bottom-3 sm:left-3 sm:block">
              {p.photos.length} photos
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col px-3 pb-3 pt-3 sm:px-4 sm:pb-4 sm:pt-4">
          <span className="text-[0.64rem] font-bold uppercase tracking-[0.22em] text-royal-text sm:text-[0.68rem]">{p.brand}</span>
          <span className="mt-1 line-clamp-2 text-[0.9rem] font-bold leading-snug text-white sm:mt-1.5 sm:text-[1.05rem]">{p.name}</span>
          <span className="mt-0.5 hidden truncate text-xs font-semibold text-slate sm:mt-1 sm:block">
            {p.code}
            {details ? ` · ${details}` : ""}
          </span>
          <span className="mt-auto block pt-3 sm:pt-4">
            <span className={`block border-t border-white/[0.08] pr-10 pt-2.5 text-[1rem] font-extrabold tracking-tight sm:pr-13 sm:pt-3 sm:text-xl ${p.soldOut ? "text-slate" : "text-white"}`}>
              {formatPrice(p.price)}
            </span>
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleList(p)}
        aria-pressed={inList}
        aria-label={inList ? `Remove ${p.name} from my list` : `Add ${p.name} to my list`}
        title={inList ? "In your list" : "Add to my list"}
        className={`btn ${inList ? "btn-light text-royal" : "btn-primary"} absolute bottom-2.5 right-2.5 size-9 sm:bottom-3.5 sm:right-3.5 sm:size-11`}
      >
        {inList ? (
          <Check key="in" className="bump size-5" strokeWidth={3} aria-hidden />
        ) : (
          <Plus key="out" className="size-5 transition-transform duration-300 group-hover:rotate-90" strokeWidth={2.75} aria-hidden />
        )}
      </button>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-none border border-line-dark bg-ink-2" aria-hidden>
      <div className="aspect-square w-full animate-pulse bg-ink-3" />
      <div className="space-y-2 px-4 pb-5 pt-4">
        <div className="h-3 w-14 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-32 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-20 animate-pulse rounded-full bg-ink-3" />
      </div>
    </div>
  );
}
