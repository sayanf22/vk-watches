"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2, ListPlus, MessageCircle, X } from "lucide-react";
import { formatPrice } from "@/lib/catalogue";
import { productMessage, productUrl } from "@/lib/list";
import { whatsappMessageHref } from "@/lib/settings";
import { TYPE_LABEL, useSettings } from "@/lib/admin/db";
import type { CatalogueProduct, CustomerType } from "@/lib/types";
import { Gallery } from "./Gallery";
import { ProductPhoto } from "./ProductPhoto";
import { QtyStepper } from "./QtyStepper";

export function ProductDialog({
  product,
  similar,
  customerName,
  inList,
  listQty,
  onAdd,
  onRemove,
  onSetQty,
  onClose,
  onOpen,
}: {
  product: CatalogueProduct | null;
  similar: CatalogueProduct[];
  customerName: string;
  inList: boolean;
  listQty: number | null;
  onAdd: (qty: number | null) => boolean;
  onRemove: () => void;
  onSetQty: (qty: number | null) => void;
  onClose: () => void;
  onOpen: (p: CatalogueProduct) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const s = useSettings();
  const [draftQty, setDraftQty] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [shownId, setShownId] = useState<string | null>(null);
  if ((product?.id ?? null) !== shownId) {
    setShownId(product?.id ?? null);
    setDraftQty(null);
    setCopied(false);
  }

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (product && !d.open) d.showModal();
    if (!product && d.open) d.close();
    bodyRef.current?.scrollTo({ top: 0 });
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only on a different product, not on live data refresh

  const p = product;
  const qty = inList ? listQty : draftQty;
  const setQty = (v: number | null) => (inList ? onSetQty(v) : setDraftQty(v));
  const enquiry = p ? whatsappMessageHref(s.whatsappNumber, productMessage(p, qty, customerName)) : "#";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={p ? `${p.brand} ${p.name}` : "Product"}
      className="product-dialog m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-ink p-0 text-paper backdrop:bg-black/80 sm:m-auto sm:h-auto sm:max-h-[min(92dvh,62rem)] sm:w-[calc(100%-3rem)] sm:max-w-[74rem] sm:rounded-[2rem] sm:border sm:border-line-dark"
    >
      {p && (
        <div ref={bodyRef} className="flex h-full max-h-[inherit] flex-col overflow-y-auto overscroll-contain">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-ink/95 px-4 py-3 sm:px-7 sm:py-4">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-mist">
              {p.category} <span className="text-slate">/</span> {p.brand}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex size-11 items-center justify-center rounded-full bg-ink-3 text-paper transition-colors hover:bg-line-dark"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <div className="grid gap-7 px-4 pb-36 sm:px-7 sm:pb-9 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
            <Gallery key={p.id} photos={p.photos} dim={p.soldOut} />

            <div className="flex flex-col">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-sky">{p.brand}</span>
              <h2 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{p.name}</h2>
              <span className="mt-1.5 text-sm font-semibold text-slate">Code {p.code}</span>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <span className={`text-3xl font-extrabold tracking-tight sm:text-4xl ${p.soldOut ? "text-slate" : "text-paper"}`}>
                  {formatPrice(p.price)}
                </span>
                {p.soldOut ? (
                  <span className="rounded-full bg-ink-3 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.1em] text-paper">Sold out</span>
                ) : (
                  <span className="rounded-full border border-line-dark px-3 py-1.5 text-xs font-bold text-mist">Available</span>
                )}
              </div>

              {p.allPrices && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-dashed border-sky/50 p-3 text-center">
                  {(Object.keys(TYPE_LABEL) as CustomerType[]).map((t) => (
                    <div key={t}>
                      <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-sky">{TYPE_LABEL[t]}</p>
                      <p className="text-base font-extrabold">{formatPrice(p.allPrices![t])}</p>
                    </div>
                  ))}
                  <p className="col-span-3 text-xs font-semibold text-slate">Admin preview: customers see only their own price.</p>
                </div>
              )}

              {p.specs.length > 0 && (
                <dl className="mt-6 grid grid-cols-2 gap-2">
                  {p.specs.map((sp) => (
                    <div key={sp.label} className="rounded-2xl bg-ink-2 px-4 py-3">
                      <dt className="text-xs font-semibold text-slate">{sp.label}</dt>
                      <dd className="mt-0.5 text-sm font-bold text-paper">{sp.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-dark p-4">
                <div>
                  <p className="text-sm font-bold">Quantity <span className="font-semibold text-slate">(optional)</span></p>
                  <p className="text-xs font-semibold text-slate">Leave it empty if you&apos;re not sure yet.</p>
                </div>
                <QtyStepper value={qty} onChange={setQty} />
              </div>

              <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-line-dark bg-ink p-3 sm:static sm:mt-4 sm:border-0 sm:bg-transparent sm:p-0">
                <div className="grid grid-cols-2 gap-2">
                  {inList ? (
                    <button
                      type="button"
                      onClick={onRemove}
                      className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-sky bg-sky/10 px-4 text-[0.95rem] font-bold text-sky transition-colors hover:bg-sky/20"
                    >
                      <Check className="size-5" aria-hidden /> In my list
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAdd(draftQty)}
                      className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-line-dark px-4 text-[0.95rem] font-bold text-paper transition-colors hover:border-mist/50"
                    >
                      <ListPlus className="size-5" aria-hidden /> Add to my list
                    </button>
                  )}
                  <a
                    href={enquiry}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-paper px-4 text-[0.95rem] font-bold text-ink transition-colors hover:bg-white"
                  >
                    <MessageCircle className="size-5" aria-hidden /> WhatsApp
                  </a>
                </div>
                <p className="hidden text-xs font-semibold text-slate sm:block">
                  WhatsApp opens with the watch name, code, price{qty ? ", quantity" : ""} and a link to this page already typed.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(productUrl(p.code)).then(
                    () => setCopied(true),
                    () => setCopied(false),
                  );
                }}
                className="mt-3 inline-flex items-center gap-2 self-start rounded-full px-1 py-2 text-sm font-bold text-mist hover:text-paper"
              >
                {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                {copied ? "Link copied" : "Copy link to this watch"}
              </button>

              {similar.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-mist">More in {p.category}</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {similar.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpen(sp)}
                        className="overflow-hidden rounded-2xl border border-line-dark bg-ink-2 text-left transition-colors hover:border-mist/35"
                      >
                        <ProductPhoto photo={sp.photos[0]} dim={sp.soldOut} className="aspect-square w-full" />
                        <span className="block truncate px-2.5 pt-2 text-sm font-bold">{sp.name}</span>
                        <span className="block px-2.5 pb-2.5 text-xs font-semibold text-mist">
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
