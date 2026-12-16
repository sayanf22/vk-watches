/**
 * The customer's enquiry list ("My list"): watches they want to ask about,
 * each with an optional quantity. Sent to VK Watches as one WhatsApp message.
 *
 * Kept in localStorage per session, so it survives the WhatsApp in-app browser
 * reloading the page. Backend phase: same, it never needs the server.
 */
import { useMemo, useSyncExternalStore } from "react";
import { formatPrice } from "./catalogue";
import type { CatalogueProduct } from "./types";

export interface ListItem {
  productId: string;
  /** null = customer didn't choose a quantity. */
  qty: number | null;
  addedAt: number;
}

export const MAX_LIST = 30;
export const MAX_QTY = 999;
const EVT = "vk:list";
const key = (owner: string) => `vk.list.${owner}`;

function read(owner: string | null): ListItem[] {
  if (!owner || typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key(owner)) ?? "[]") as ListItem[];
  } catch {
    return [];
  }
}

function write(owner: string, items: ListItem[]) {
  localStorage.setItem(key(owner), JSON.stringify(items));
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key?.startsWith("vk.list.") && cb();
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useList(owner: string | null) {
  const raw = useSyncExternalStore(
    subscribe,
    () => (owner ? localStorage.getItem(key(owner)) ?? "[]" : "[]"),
    () => "[]",
  );
  const items = useMemo(() => JSON.parse(raw) as ListItem[], [raw]);
  const has = (id: string) => items.some((i) => i.productId === id);
  return {
    items,
    has,
    qtyOf: (id: string) => items.find((i) => i.productId === id)?.qty ?? null,
    add: (id: string, qty: number | null = null) => {
      if (!owner) return false;
      const cur = read(owner);
      if (cur.some((i) => i.productId === id)) {
        write(owner, cur.map((i) => (i.productId === id ? { ...i, qty: qty ?? i.qty } : i)));
        return true;
      }
      if (cur.length >= MAX_LIST) return false;
      write(owner, [...cur, { productId: id, qty, addedAt: Date.now() }]);
      return true;
    },
    remove: (id: string) => owner && write(owner, read(owner).filter((i) => i.productId !== id)),
    setQty: (id: string, qty: number | null) =>
      owner && write(owner, read(owner).map((i) => (i.productId === id ? { ...i, qty } : i))),
    clear: () => owner && write(owner, []),
  };
}

export function productUrl(code: string): string {
  return `${window.location.origin}/catalogue?p=${encodeURIComponent(code)}`;
}

const specLine = (p: CatalogueProduct) =>
  p.specs
    .filter((s) => s.label === "Dial size" || s.label === "Strap")
    .map((s) => s.value)
    .join(" · ");

/** WhatsApp text for one watch. */
export function productMessage(p: CatalogueProduct, qty: number | null, customer: string): string {
  const lines = [
    "Hi VK Watches, I'd like to know more about this watch:",
    "",
    `*${p.brand} ${p.name}*`,
    `Code: ${p.code}`,
    `Category: ${p.category}`,
    specLine(p) ? `Details: ${specLine(p)}` : null,
    `Price: ${formatPrice(p.price)}`,
    qty ? `Quantity: ${qty}` : null,
    p.soldOut ? "(Shown as sold out, please tell me when it's back)" : null,
    `Link: ${productUrl(p.code)}`,
    "",
    `Name: ${customer}`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/** WhatsApp text for the whole list. */
export function listMessage(
  rows: { p: CatalogueProduct; qty: number | null }[],
  customer: string,
  note: string,
): string {
  const out = [`Hi VK Watches, I'd like to enquire about these ${rows.length} watches:`, ""];
  rows.forEach(({ p, qty }, i) => {
    out.push(`${i + 1}. *${p.brand} ${p.name}* (${p.code})`);
    out.push(`   ${formatPrice(p.price)}${qty ? ` × ${qty} = ${formatPrice(p.price * qty)}` : " · quantity not decided"}${p.soldOut ? " · sold out" : ""}`);
    out.push(`   ${productUrl(p.code)}`);
  });
  const withQty = rows.filter((r) => r.qty);
  if (withQty.length) {
    const total = withQty.reduce((a, r) => a + r.p.price * (r.qty ?? 0), 0);
    const units = withQty.reduce((a, r) => a + (r.qty ?? 0), 0);
    out.push("", `Estimated total for ${units} ${units === 1 ? "piece" : "pieces"}: ${formatPrice(total)}`);
  }
  if (note.trim()) out.push("", `Note: ${note.trim()}`);
  out.push("", `Name: ${customer}`);
  return out.join("\n");
}
