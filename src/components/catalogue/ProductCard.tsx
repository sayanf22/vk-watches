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
    <article
      className={`group relative flex flex-col overflow-hidden rounded-[1.5rem] border bg-ink-2 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 ${
        inList ? "border-sky/70" : "border-line-dark hover:border-mist/30"
      }`}
    >
      <button
        type="button"
        onClick={(e) => onOpen(p, e.currentTarget.querySelector("[data-card-photo]")?.getBoundingClientRect())}
        className="flex flex-1 flex-col text-left"
        aria-label={`${p.brand} ${p.name}${p.soldOut ? ", sold out" : ""}`}
      >
        <div data-card-photo className="relative aspect-square w-full overflow-hidden">
          <ProductPhoto
            photo={p.photos[0]}
            dim={p.soldOut}
            eager={eager}
            className="absolute inset-0 size-full transition-[transform,opacity] duration-700 ease-out group-hover:scale-[1.04]"
          />
          {second && !p.soldOut && (
            <ProductPhoto
              photo={second}
              className="absolute inset-0 size-full opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            />
          )}
          <div className="absolute left-3 top-3 flex gap-1.5">
            {p.soldOut ? (
              <span className="rounded-full bg-ink px-2.5 py-1 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-paper">
                Sold out
              </span>
            ) : p.isNew ? (
              <span className="rounded-full bg-sky px-2.5 py-1 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-ink">
                New
              </span>
            ) : null}
          </div>
          {p.photos.length > 1 && (
            <span className="absolute bottom-3 left-3 rounded-full bg-ink/80 px-2 py-0.5 text-[0.68rem] font-bold text-paper">
              {p.photos.length} photos
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
          <span className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-mist">{p.brand}</span>
          <span className="mt-1 line-clamp-2 text-[1.02rem] font-bold leading-snug text-paper">{p.name}</span>
          <span className="mt-1 truncate text-xs font-semibold text-slate">
            {p.code}
            {details ? ` · ${details}` : ""}
          </span>
          <span className={`mt-3 pr-12 text-lg font-extrabold tracking-tight ${p.soldOut ? "text-slate" : "text-paper"}`}>
            {formatPrice(p.price)}
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleList(p)}
        aria-pressed={inList}
        aria-label={inList ? `Remove ${p.name} from my list` : `Add ${p.name} to my list`}
        title={inList ? "In your list" : "Add to my list"}
        className={`absolute bottom-3.5 right-3.5 flex size-10 items-center justify-center rounded-full transition-colors ${
          inList ? "bg-sky text-ink" : "bg-paper text-ink hover:bg-white"
        }`}
      >
        {inList ? <Check className="size-5" strokeWidth={2.75} aria-hidden /> : <Plus className="size-5" strokeWidth={2.75} aria-hidden />}
      </button>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[1.5rem] border border-line-dark bg-ink-2" aria-hidden>
      <div className="aspect-square w-full animate-pulse bg-ink-3" />
      <div className="space-y-2 px-4 pb-5 pt-4">
        <div className="h-3 w-14 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-32 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-20 animate-pulse rounded-full bg-ink-3" />
      </div>
    </div>
  );
}
