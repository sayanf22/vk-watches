import { formatPrice } from "@/lib/catalogue";
import type { CatalogueProduct } from "@/lib/types";
import { ProductPhoto } from "./ProductPhoto";

export function ProductCard({
  product,
  onOpen,
  eager = false,
}: {
  product: CatalogueProduct;
  onOpen: (p: CatalogueProduct) => void;
  eager?: boolean;
}) {
  const p = product;
  return (
    <button
      type="button"
      onClick={() => onOpen(p)}
      className="group flex w-full flex-col rounded-[1.5rem] border border-line-dark bg-ink-2 p-2 text-left transition-colors hover:border-mist/35 sm:p-2.5"
      aria-label={`${p.brand} ${p.name}${p.soldOut ? ", sold out" : ""}`}
    >
      <div className="relative">
        <ProductPhoto
          photo={p.photos[0]}
          dim={p.soldOut}
          eager={eager}
          className="aspect-[4/5] w-full rounded-[1.15rem] transition-transform duration-500 group-hover:scale-[1.01]"
        />
        <div className="absolute left-2 top-2 flex gap-1.5">
          {p.soldOut ? (
            <span className="rounded-full bg-ink px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-[0.08em] text-paper">
              Sold out
            </span>
          ) : p.isNew ? (
            <span className="rounded-full bg-sky px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-[0.08em] text-ink">
              New
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-3 sm:px-2">
        <span className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-mist">{p.brand}</span>
        <span className="mt-0.5 text-base font-bold leading-snug text-paper sm:text-lg">{p.name}</span>
        <span className="mt-0.5 text-xs font-semibold text-slate">{p.code}</span>
        <span className={`mt-3 text-base font-extrabold sm:text-lg ${p.soldOut ? "text-slate" : "text-paper"}`}>
          {formatPrice(p.price)}
        </span>
      </div>
    </button>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="rounded-[1.5rem] border border-line-dark bg-ink-2 p-2 sm:p-2.5" aria-hidden>
      <div className="aspect-[4/5] w-full animate-pulse rounded-[1.15rem] bg-ink-3" />
      <div className="space-y-2 px-1.5 pb-2 pt-3">
        <div className="h-3 w-14 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-28 animate-pulse rounded-full bg-ink-3" />
        <div className="h-4 w-20 animate-pulse rounded-full bg-ink-3" />
      </div>
    </div>
  );
}
