"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2, ListPlus, MessageCircle, X } from "lucide-react";
import { formatPrice } from "@/lib/catalogue";
import { productMessage, productUrl } from "@/lib/list";
import { whatsappMessageHref } from "@/lib/settings";
import { TYPE_LABEL, useSettings } from "@/lib/admin/db";
import type { CatalogueProduct, CustomerType } from "@/lib/types";
import { Gallery } from "./Gallery";
import { animateClose, animateOpen } from "./openAnimation";
import { ProductPhoto } from "./ProductPhoto";
import { QtyStepper } from "./QtyStepper";

export function ProductDialog({
  product,
  originRef,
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
  /** Where the tapped card's photo was, so the photo can fly from there. */
  originRef: React.RefObject<DOMRect | null>;
  similar: CatalogueProduct[];
  customerName: string;
  inList: boolean;
  listQty: number | null;
  onAdd: (qty: number | null) => boolean;
  onRemove: () => void;
  onSetQty: (qty: number | null) => void;
  onClose: () => void;
  onOpen: (p: CatalogueProduct, from?: DOMRect) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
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
    if (product && !d.open) {
      closing.current = false;
      d.showModal();
      animateOpen(d, originRef.current, product.photos[0]?.src);
      originRef.current = null;
    } else if (product) {
      // Switched to another watch inside the window.
      bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      d.querySelectorAll<HTMLElement>("[data-rise]").forEach((el, i) =>
        el.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], {
          duration: 360,
          delay: i * 35,
          easing: "cubic-bezier(.2,.8,.2,1)",
          fill: "backwards",
        }),
      );
    } else if (d.open) d.close();
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only on a different product, not on live data refresh

  const requestClose = () => {
    const d = ref.current;
    if (!d || closing.current || !product) return;
    closing.current = true;
    // The card this watch came from, so the photo can fly back into it.
    const card = document.querySelector(`[data-product-id="${CSS.escape(product.id)}"] [data-card-photo]`);
    const shown = d.querySelector<HTMLImageElement>("[data-gallery-frame] img");
    // animateClose closes the dialog itself; the dialog's close event then calls onClose once.
    animateClose(d, card?.getBoundingClientRect() ?? null, shown?.currentSrc || product.photos[0]?.src, () => {});
  };

  const p = product;
  const qty = inList ? listQty : draftQty;
  const setQty = (v: number | null) => (inList ? onSetQty(v) : setDraftQty(v));
  const enquiry = p ? whatsappMessageHref(s.whatsappNumber, productMessage(p, qty, customerName)) : "#";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) requestClose();
      }}
      aria-label={p ? `${p.brand} ${p.name}` : "Product"}
      className="product-dialog vk-customer m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-line-dark bg-ink p-0 text-paper backdrop:bg-black/85 sm:m-auto sm:h-auto sm:max-h-[min(92dvh,62rem)] sm:w-[calc(100%-3rem)] sm:max-w-[74rem] sm:rounded-[2rem] sm:border"
    >
      {p && (
        <div ref={bodyRef} className="flex h-full max-h-[inherit] flex-col overflow-y-auto overscroll-contain no-scrollbar">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-ink/90 px-4 py-3 backdrop-blur-md sm:px-7 sm:py-4">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-mist">
              {p.category} <span className="text-slate">/</span> {p.brand}
            </span>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close"
              className="flex size-11 items-center justify-center rounded-full bg-ink-3 text-paper transition-[background-color,transform] hover:bg-line-dark active:scale-95"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <div className="grid gap-7 px-4 pb-36 sm:px-7 sm:pb-9 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
            <div className="md:sticky md:top-20 md:self-start">
              <Gallery key={p.id} photos={p.photos} dim={p.soldOut} />
            </div>

            <div className="flex flex-col gap-6">
              <div data-rise>
                <span className="text-xs font-bold uppercase tracking-[0.22em] text-royal-text">{p.brand}</span>
                <h2 className="mt-2 font-display text-[1.7rem] uppercase leading-tight sm:text-[2.3rem]">{p.name}</h2>
                <span className="mt-1.5 block text-sm font-semibold text-slate">Code {p.code}</span>
              </div>

              <div data-rise className="flex flex-wrap items-center gap-3">
                <span className={`text-3xl font-extrabold tracking-tight sm:text-[2.5rem] ${p.soldOut ? "text-slate" : "text-paper"}`}>
                  {formatPrice(p.price)}
                </span>
                {p.soldOut ? (
                  <span className="rounded-full bg-ink-3 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.1em] text-paper">Sold out</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line-dark px-3 py-1.5 text-xs font-bold text-mist">
                    <span className="size-1.5 rounded-full bg-ok" aria-hidden /> Available
                  </span>
                )}
              </div>

              {p.allPrices && (
                <div data-rise className="grid grid-cols-3 gap-2 rounded-2xl border border-dashed border-royal/60 p-3 text-center">
                  {(Object.keys(TYPE_LABEL) as CustomerType[]).map((t) => (
                    <div key={t}>
                      <p className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-royal-text">{TYPE_LABEL[t]}</p>
                      <p className="text-base font-extrabold">{formatPrice(p.allPrices![t])}</p>
                    </div>
                  ))}
                  <p className="col-span-3 text-xs font-semibold text-slate">Admin preview: customers see only their own price.</p>
                </div>
              )}

              {p.specs.length > 0 && (
                <dl data-rise className="grid grid-cols-2 gap-2">
                  {p.specs.map((sp) => (
                    <div key={sp.label} className="rounded-2xl bg-ink-2 px-4 py-3">
                      <dt className="text-xs font-semibold text-slate">{sp.label}</dt>
                      <dd className="mt-0.5 text-sm font-bold text-paper">{sp.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <div data-rise className="flex flex-col gap-3 rounded-[1.5rem] border border-line-dark bg-ink-2/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">
                      Quantity <span className="font-semibold text-slate">(optional)</span>
                    </p>
                    <p className="text-xs font-semibold text-slate">Leave it empty if you&apos;re not sure yet.</p>
                  </div>
                  <QtyStepper value={qty} onChange={setQty} />
                </div>

                <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-line-dark bg-ink/95 p-3 backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
                  <div className="grid grid-cols-2 gap-2">
                    {inList ? (
                      <button
                        type="button"
                        onClick={onRemove}
                        className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-royal bg-royal/15 px-4 text-[0.95rem] font-bold text-paper transition-[background-color,transform] hover:bg-royal/25 active:scale-[.98]"
                      >
                        <Check className="size-5 text-royal-text" aria-hidden /> In my list
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAdd(draftQty)}
                        className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-royal px-4 text-[0.95rem] font-bold text-white shadow-[0_14px_36px_-14px_rgba(36,86,224,0.9)] transition-[background-color,transform] hover:bg-royal-deep active:scale-[.98]"
                      >
                        <ListPlus className="size-5" aria-hidden /> Add to my list
                      </button>
                    )}
                    <a
                      href={enquiry}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-line-dark bg-ink-2 px-4 text-[0.95rem] font-bold text-paper transition-[border-color,transform] hover:border-mist/50 active:scale-[.98]"
                    >
                      <MessageCircle className="size-5" aria-hidden /> WhatsApp
                    </a>
                  </div>
                </div>
                <p className="hidden text-xs font-semibold text-slate sm:block">
                  WhatsApp opens with the watch name, code, price{qty ? ", quantity" : ""} and a link to this page already typed.
                </p>
              </div>

              <button
                data-rise
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(productUrl(p.code)).then(
                    () => setCopied(true),
                    () => setCopied(false),
                  );
                }}
                className="-mt-3 inline-flex items-center gap-2 self-start rounded-full px-1 py-2 text-sm font-bold text-mist hover:text-paper"
              >
                {copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                {copied ? "Link copied" : "Copy link to this watch"}
              </button>

              {similar.length > 0 && (
                <div data-rise>
                  <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-mist">More from {p.brand}</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {similar.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onOpen(sp)}
                        className="group overflow-hidden border border-line-dark bg-ink-2 text-left transition-colors hover:border-mist/35"
                      >
                        <span className="block overflow-hidden">
                          <ProductPhoto
                            photo={sp.photos[0]}
                            dim={sp.soldOut}
                            className="aspect-square w-full transition-transform duration-500 group-hover:scale-105"
                          />
                        </span>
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
