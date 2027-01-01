"use client";

import { useEffect, useRef, useState } from "react";
import { ListChecks, MessageCircle, Trash2, X } from "lucide-react";
import { formatPrice } from "@/lib/catalogue";
import { listMessage, type ListItem } from "@/lib/list";
import { whatsappMessageHref } from "@/lib/settings";
import { useSettings } from "@/lib/admin/db";
import type { CatalogueProduct } from "@/lib/types";
import { ProductPhoto } from "./ProductPhoto";
import { QtyStepper } from "./QtyStepper";

export function ListDrawer({
  open,
  onClose,
  items,
  products,
  customerName,
  onSetQty,
  onRemove,
  onClear,
  onOpenProduct,
}: {
  open: boolean;
  onClose: () => void;
  items: ListItem[];
  products: CatalogueProduct[];
  customerName: string;
  onSetQty: (id: string, qty: number | null) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onOpenProduct: (p: CatalogueProduct) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const s = useSettings();
  const [note, setNote] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  const rows = items
    .map((i) => ({ i, p: products.find((x) => x.id === i.productId) }))
    .filter((r): r is { i: ListItem; p: CatalogueProduct } => !!r.p);
  const withQty = rows.filter((r) => r.i.qty);
  const pieces = withQty.reduce((a, r) => a + (r.i.qty ?? 0), 0);
  const total = withQty.reduce((a, r) => a + r.p.price * (r.i.qty ?? 0), 0);
  const href = whatsappMessageHref(
    s.whatsappNumber,
    listMessage(rows.map((r) => ({ p: r.p, qty: r.i.qty })), customerName, note),
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="My list"
      className="list-dialog vk-customer m-0 mt-auto h-[92dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-[2rem] border-t border-line-dark bg-ink-2 p-0 text-paper backdrop:bg-black/70 sm:ml-auto sm:mr-0 sm:mt-0 sm:h-dvh sm:w-[30rem] sm:rounded-none sm:rounded-l-[2rem] sm:border-l sm:border-t-0"
    >
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
            <div>
              <h2 className="text-xl font-extrabold">My list</h2>
              <p className="text-sm font-semibold text-mist">
                {rows.length} {rows.length === 1 ? "watch" : "watches"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close list"
              onClick={onClose}
              className="flex size-11 items-center justify-center rounded-full bg-ink-3 hover:bg-line-dark"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-ink-3 text-royal-text">
                <ListChecks className="size-7" aria-hidden />
              </span>
              <p className="mt-5 text-lg font-bold">Your list is empty</p>
              <p className="mt-1 text-sm text-mist">
                Tap the + on any watch to add it. Then send the whole list to VK Watches on WhatsApp in one message.
              </p>
              <button type="button" onClick={onClose} className="mt-6 rounded-full bg-paper px-6 py-3 text-sm font-bold text-ink">
                Browse watches
              </button>
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4">
                <p className="mx-2 mb-3 rounded-2xl bg-ink px-4 py-3 text-xs font-semibold text-mist">
                  Quantity is optional. Set it for watches you know you want, leave the rest empty.
                </p>
                <ul className="flex flex-col gap-2">
                  {rows.map(({ i, p }) => (
                    <li key={p.id} className="flex gap-3 rounded-2xl border border-line-dark bg-ink p-2.5">
                      <button type="button" onClick={() => onOpenProduct(p)} className="shrink-0" aria-label={`Open ${p.name}`}>
                        <ProductPhoto photo={p.photos[0]} dim={p.soldOut} className="size-20 rounded-xl" />
                      </button>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" onClick={() => onOpenProduct(p)} className="min-w-0 text-left">
                            <span className="block text-[0.68rem] font-bold uppercase tracking-[0.14em] text-mist">{p.brand}</span>
                            <span className="block truncate text-sm font-bold">{p.name}</span>
                            <span className="block text-xs font-semibold text-slate">
                              {p.code}
                              {p.soldOut ? " · Sold out" : ""}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${p.name}`}
                            onClick={() => onRemove(p.id)}
                            className="flex size-8 shrink-0 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                          <QtyStepper size="sm" value={i.qty} onChange={(v) => onSetQty(p.id, v)} />
                          <span className="text-right text-sm font-extrabold">
                            {i.qty ? formatPrice(p.price * i.qty) : formatPrice(p.price)}
                            {i.qty && i.qty > 1 ? (
                              <span className="block text-[0.7rem] font-semibold text-slate">{formatPrice(p.price)} each</span>
                            ) : null}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <label className="mx-1 mt-4 block pb-4">
                  <span className="text-sm font-bold">Message <span className="font-semibold text-slate">(optional)</span></span>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, 300))}
                    placeholder="e.g. Need these by Friday, or ask about other colours"
                    className="mt-2 min-h-20 w-full rounded-2xl border border-line-dark bg-ink px-4 py-3 text-sm text-paper placeholder:text-slate focus:border-royal focus:outline-none"
                  />
                </label>
              </div>

              <div className="border-t border-line-dark px-5 pb-5 pt-4 sm:px-6">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-mist">
                    {withQty.length ? `Estimated total, ${pieces} ${pieces === 1 ? "piece" : "pieces"}` : "No quantities set"}
                  </span>
                  <span className="text-xl font-extrabold">{withQty.length ? formatPrice(total) : "–"}</span>
                </div>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full text-base font-bold transition-colors bg-royal text-white shadow-[0_16px_40px_-16px_rgba(36,86,224,0.95)] hover:bg-royal-deep"
                >
                  <MessageCircle className="size-5" aria-hidden /> Send list on WhatsApp
                </a>
                <p className="mt-2 text-center text-xs font-semibold text-slate">
                  Sends every watch with its code, price, quantity and link.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmClear) {
                      onClear();
                      setConfirmClear(false);
                    } else setConfirmClear(true);
                  }}
                  className="mt-2 w-full rounded-full py-2.5 text-sm font-bold text-mist hover:text-paper"
                >
                  {confirmClear ? "Tap again to clear the list" : "Clear list"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
