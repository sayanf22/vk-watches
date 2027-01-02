"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Link2, ListPlus, MessageCircle } from "lucide-react";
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const closing = useRef(false);
  const s = useSettings();
  const [draftQty, setDraftQty] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  // The last watch shown stays on screen while the window animates away (X, Esc or the back button).
  const [kept, setKept] = useState<CatalogueProduct | null>(null);
  if (product && product !== kept) setKept(product);
  const p = product ?? kept;

  const [shownId, setShownId] = useState<string | null>(null);
  if ((p?.id ?? null) !== shownId) {
    setShownId(p?.id ?? null);
    setDraftQty(null);
    setCopied(false);
  }

  const close = (watch: CatalogueProduct) => {
    const d = ref.current;
    if (!d || closing.current) return;
    closing.current = true;
    // The card this watch came from, so the stage can shrink back into it.
    const card = document.querySelector(`[data-product-id="${CSS.escape(watch.id)}"] [data-card-photo]`);
    const shown = d.querySelector<HTMLImageElement>("[data-gallery-frame] img");
    // animateClose closes the dialog itself; the dialog's close event then calls onClose once.
    animateClose(d, card?.getBoundingClientRect() ?? null, shown?.currentSrc || watch.photos[0]?.src, () => setKept(null));
  };

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (product && !d.open) {
      closing.current = false;
      d.showModal();
      scrollRef.current?.scrollTo({ top: 0 });
      panelRef.current?.scrollTo({ top: 0 });
      animateOpen(d, originRef.current, product.photos[0]?.src);
      originRef.current = null;
    } else if (product) {
      // Switched to another watch inside the window.
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      panelRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      d.querySelector("[data-gallery-frame]")?.animate([{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "none" }], {
        duration: 480,
        easing: "cubic-bezier(.2,.8,.2,1)",
      });
      d.querySelectorAll<HTMLElement>("[data-rise]").forEach((el, i) =>
        el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], {
          duration: 420,
          delay: i * 45,
          easing: "cubic-bezier(.2,.8,.2,1)",
          fill: "backwards",
        }),
      );
    } else if (d.open) {
      // Closed by the back button: animate out too.
      if (kept) close(kept);
      else d.close();
    } else if (kept) queueMicrotask(() => setKept(null));
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- only on a different product, not on live data refresh

  const requestClose = () => {
    if (product) close(product);
  };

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
      aria-label={p ? `${p.brand} ${p.name}` : "Product"}
      className="product-dialog vk-customer m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-paper backdrop:bg-transparent"
    >
      {p && (
        <>
          {/* Phones: dims the page behind while the window slides. */}
          <div data-scrim aria-hidden className="absolute inset-0 bg-black/70 lg:hidden" />
          <div data-sheet className="relative h-full overflow-hidden">
          <div data-wipe aria-hidden className="stage-bg absolute inset-0" />
          <div className="relative flex h-full flex-col lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(25rem,1fr)] lg:grid-rows-[minmax(0,1fr)_auto]">
            {/* Top bar over the stage */}
            <div
              data-stage-fade
              className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-end gap-3 p-3 sm:p-5 lg:static lg:col-start-1 lg:row-start-1 lg:justify-between lg:self-start lg:p-7"
            >
              <span className="hidden truncate text-xs font-bold uppercase tracking-[0.22em] text-white/80 lg:block">
                {p.category} <span className="text-white/40">/</span> {p.brand}
              </span>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                className="group btn pointer-events-auto h-11 bg-ink/70 px-4 text-sm text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)] hover:bg-ink/80 lg:bg-ink/55 lg:backdrop-blur-md"
              >
                <ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" aria-hidden />
                Close
              </button>
            </div>

            <div ref={scrollRef} className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain lg:contents">
              {/* Stage */}
              <section className="relative flex flex-col px-5 pb-10 pt-18 sm:px-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-0 lg:justify-center lg:px-14 lg:py-20">
                <div className="mx-auto w-full max-w-[30rem] lg:max-w-[min(100%,calc(100dvh-17rem))]">
                  <Gallery key={p.id} photos={p.photos} dim={p.soldOut} />
                </div>
              </section>

              {/* Details */}
              <section
                ref={panelRef}
                data-panel
                className="panel-bg no-scrollbar relative flex flex-col gap-6 rounded-t-[2rem] px-5 pb-8 pt-7 sm:px-8 lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:overflow-y-auto lg:rounded-none lg:px-10 lg:pb-6 lg:pt-14 lg:shadow-[-40px_0_80px_-40px_rgba(0,0,0,0.9)]"
              >
                <div data-rise>
                  <span className="kicker text-xs font-bold uppercase tracking-[0.24em] text-royal-text">{p.brand}</span>
                  <h2 className="mt-3 font-display text-[1.7rem] uppercase leading-[1.12] text-white sm:text-[2.2rem]">{p.name}</h2>
                  <span className="mt-2 block text-sm font-semibold text-slate">Code {p.code}</span>
                </div>

                <div data-rise className="flex flex-wrap items-center gap-3 border-y border-white/[0.08] py-4">
                  <span className={`text-3xl font-extrabold tracking-tight sm:text-[2.4rem] ${p.soldOut ? "text-slate" : "text-white"}`}>
                    {formatPrice(p.price)}
                  </span>
                  {p.soldOut ? (
                    <span className="ml-auto rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.1em] text-white">Sold out</span>
                  ) : (
                    <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-mist">
                      <span className="size-1.5 rounded-full bg-ok shadow-[0_0_10px_2px_rgba(127,212,168,0.7)]" aria-hidden /> Available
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
                  <dl data-rise className="grid grid-cols-2 gap-x-5">
                    {p.specs.map((sp) => (
                      <div key={sp.label} className="border-b border-white/[0.08] py-3">
                        <dt className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-slate">{sp.label}</dt>
                        <dd className="mt-1 text-sm font-bold text-white">{sp.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                <div data-rise className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">
                      Quantity <span className="font-semibold text-slate">(optional)</span>
                    </p>
                    <p className="text-xs font-semibold text-slate">Leave it empty if you&apos;re not sure yet.</p>
                  </div>
                  <QtyStepper value={qty} onChange={setQty} />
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
                  className="btn btn-ghost h-11 self-start px-5 text-sm"
                >
                  {copied ? <Check key="done" className="bump size-4 text-royal-text" aria-hidden /> : <Link2 className="size-4 text-royal-text" aria-hidden />}
                  {copied ? "Link copied" : "Copy link to this watch"}
                </button>

                {similar.length > 0 && (
                  <div data-rise>
                    <h3 className="kicker text-xs font-bold uppercase tracking-[0.18em] text-mist">More from {p.brand}</h3>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                      {similar.map((sp) => (
                        <button key={sp.id} type="button" onClick={() => onOpen(sp)} className="card group overflow-hidden rounded-2xl text-left">
                          <span className="block overflow-hidden rounded-2xl">
                            <ProductPhoto
                              photo={sp.photos[0]}
                              dim={sp.soldOut}
                              className="aspect-square w-full transition-transform duration-700 ease-out group-hover:scale-110"
                            />
                          </span>
                          <span className="block truncate px-2.5 pt-2 text-sm font-bold">{sp.name}</span>
                          <span className="block px-2.5 pb-2.5 text-xs font-semibold text-mist">{sp.soldOut ? "Sold out" : formatPrice(sp.price)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Actions: always in reach */}
            <div data-panel className="panel-bg relative border-t border-white/[0.08] px-3 pb-3 pt-3 sm:px-8 sm:pb-5 sm:pt-4 lg:col-start-2 lg:row-start-2 lg:px-10 lg:pb-8">
              <div className="grid grid-cols-2 gap-2.5">
                {inList ? (
                  <button key="in" type="button" onClick={onRemove} className="btn btn-ghost h-14 px-4 text-[0.95rem]">
                    <Check className="bump size-5 text-royal-text" strokeWidth={3} aria-hidden /> In my list
                  </button>
                ) : (
                  <button key="add" type="button" onClick={() => onAdd(draftQty)} className="btn btn-primary h-14 px-4 text-[0.95rem]">
                    <ListPlus className="size-5" aria-hidden /> Add to my list
                  </button>
                )}
                <a href={enquiry} target="_blank" rel="noopener noreferrer" className="btn btn-light h-14 px-4 text-[0.95rem]">
                  <MessageCircle className="size-5" aria-hidden /> WhatsApp
                </a>
              </div>
              <p className="mt-2.5 hidden text-xs font-semibold text-slate sm:block">
                WhatsApp opens with the watch name, code, price{qty ? ", quantity" : ""} and a link to this page already typed.
              </p>
            </div>
          </div>
          </div>
        </>
      )}
    </dialog>
  );
}
