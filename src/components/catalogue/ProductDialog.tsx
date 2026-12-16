"use client";

import { useEffect, useRef } from "react";
import { MessageCircle, X } from "lucide-react";
import { formatPrice } from "@/lib/catalogue";
import { whatsappMessageHref } from "@/lib/settings";
import { useSettings } from "@/lib/admin/db";
import type { CatalogueProduct } from "@/lib/types";
import { Gallery } from "./Gallery";
import { ProductPhoto } from "./ProductPhoto";

export function ProductDialog({
  product,
  similar,
  onClose,
  onOpen,
}: {
  product: CatalogueProduct | null;
  similar: CatalogueProduct[];
  onClose: () => void;
  onOpen: (p: CatalogueProduct) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (product && !d.open) d.showModal();
    if (!product && d.open) d.close();
    bodyRef.current?.scrollTo({ top: 0 });
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only on a different product, not on live data refresh

  const s = useSettings();
  const p = product;
  const enquiry = p
    ? whatsappMessageHref(
        s.whatsappNumber,
        `Hi VK Watches, I'm interested in ${p.brand} ${p.name} (code ${p.code}).`,
      )
    : "#";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={p ? `${p.brand} ${p.name}` : "Product"}
      className="product-dialog m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-ink p-0 text-paper backdrop:bg-black/75 sm:m-auto sm:h-auto sm:max-h-[min(92dvh,64rem)] sm:w-[calc(100%-3rem)] sm:max-w-[76rem] sm:rounded-[2rem] sm:border sm:border-line-dark"
    >
      {p && (
        <div ref={bodyRef} className="flex h-full max-h-[inherit] flex-col overflow-y-auto overscroll-contain">
          <div className="sticky top-0 z-10 flex items-center justify-between bg-ink px-4 py-3 sm:px-6 sm:py-4">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-mist">{p.category}</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-11 items-center justify-center rounded-full bg-ink-3 text-paper transition-colors hover:bg-line-dark"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <div className="grid gap-6 px-4 pb-28 sm:px-6 sm:pb-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-10">
            <Gallery key={p.id} photos={p.photos} dim={p.soldOut} />

            <div className="flex flex-col">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-sky">{p.brand}</span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{p.name}</h2>
              <span className="mt-1 text-sm font-semibold text-slate">Code {p.code}</span>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <span className={`text-3xl font-extrabold ${p.soldOut ? "text-slate" : "text-paper"}`}>
                  {formatPrice(p.price)}
                </span>
                {p.soldOut && (
                  <span className="rounded-full bg-ink-3 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.1em] text-paper">
                    Sold out
                  </span>
                )}
              </div>

              <dl className="mt-7 divide-y divide-line-dark rounded-2xl border border-line-dark bg-ink-2 px-5">
                {p.specs.map((sp) => (
                  <div key={sp.label} className="flex items-center justify-between gap-4 py-3.5 text-sm">
                    <dt className="text-mist">{sp.label}</dt>
                    <dd className="text-right font-semibold text-paper">{sp.value}</dd>
                  </div>
                ))}
              </dl>

              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line-dark bg-ink p-4 sm:static sm:mt-7 sm:border-0 sm:bg-transparent sm:p-0">
                <a
                  href={enquiry}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-paper px-6 py-4 text-base font-bold text-ink transition-colors hover:bg-white"
                >
                  <MessageCircle className="size-5" aria-hidden />
                  {p.soldOut ? "Ask on WhatsApp when it's back" : "Enquire on WhatsApp"}
                </a>
              </div>

              {similar.length > 0 && (
                <div className="mt-9">
                  <h3 className="text-sm font-bold uppercase tracking-[0.14em] text-mist">More in {p.category}</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {similar.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpen(sp)}
                        className="rounded-2xl border border-line-dark bg-ink-2 p-1.5 text-left transition-colors hover:border-mist/35"
                      >
                        <ProductPhoto photo={sp.photos[0]} dim={sp.soldOut} className="aspect-[4/5] w-full rounded-xl" />
                        <span className="block truncate px-1 pt-2 text-sm font-bold">{sp.name}</span>
                        <span className="block px-1 pb-1 text-xs font-semibold text-mist">
                          {sp.soldOut ? "Sold out" : formatPrice(sp.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
