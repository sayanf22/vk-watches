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
  // The content stays on screen until the drawer has slid away.
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);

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
      onTransitionEnd={(e) => {
        if (e.target === ref.current && !open) setShown(false);
      }}
      aria-label="My list"
      className="cx-drawer vk-customer m-0 mt-auto h-[92dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-[2rem] border-t border-white/10 bg-ink-2 p-0 text-paper sm:ml-auto sm:mr-0 sm:mt-0 sm:h-dvh sm:w-[30rem] sm:rounded-none sm:rounded-l-[2rem] sm:border-l sm:border-t-0"
    >
      {(open || shown) && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
            <div>
              <h2 className="text-xl font-extrabold">My list</h2>
              <p className="text-sm font-semibold text-mist">
                {rows.length} {rows.length === 1 ? "watch" : "watches"}
              </p>
            </div>
            <button type="button" aria-label="Close list" onClick={onClose} className="btn btn-ghost size-11">
              <X className="size-5" aria-hidden />
            </button>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex size-18 items-center justify-center rounded-full bg-gradient-to-br from-[#3d72f6] to-[#0b1a52] text-white shadow-[0_20px_50px_-18px_rgba(61,114,246,1)]">
                <ListChecks className="size-7" aria-hidden />
              </span>
              <p className="mt-5 text-lg font-bold">Your list is empty</p>
              <p className="mt-1 text-sm text-mist">
                Tap the + on any watch to add it. Then send the whole list to VK Watches on WhatsApp in one message.
              </p>
              <button type="button" onClick={onClose} className="btn btn-primary mt-7 h-12 px-7 text-sm">
                Browse watches
              </button>
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4">
                <p className="mx-2 mb-3 rounded-2xl bg-white/[0.04] px-4 py-3 text-xs font-semibold text-mist ring-1 ring-white/[0.07]">
                  Quantity is optional. Set it for watches you know you want, leave the rest empty.
                </p>
                <ul className="flex flex-col gap-2">
                  {rows.map(({ i, p }) => (
                    <li key={p.id} className="animate-rise flex gap-3 rounded-2xl bg-white/[0.04] p-2.5 ring-1 ring-white/[0.08]">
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
                            className="flex size-8 shrink-0 items-center justify-center rounded-full text-mist transition-[background-color,color,scale] hover:bg-danger/15 hover:text-danger active:scale-85"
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
                    className="field mt-2 min-h-20 w-full rounded-2xl px-4 py-3 text-sm text-white placeholder:text-slate"
                  />
                </label>
              </div>

              <div className="border-t border-white/[0.08] bg-gradient-to-b from-[#0b1122] to-[#05070d] px-5 pb-5 pt-4 sm:px-6">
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
                  className="btn btn-primary mt-4 h-14 w-full text-base"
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
                  className={`btn mt-2 h-11 w-full text-sm ${confirmClear ? "bg-danger/15 text-danger" : "text-mist hover:text-white"}`}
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
