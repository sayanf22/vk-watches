/**
 * The customer's enquiry list ("My list"): watches they want to ask about,
 * each with an optional quantity. Sent to VK Watches as one WhatsApp message.
 *
 * Customers: saved on the server per customer (one mobile number = one customer),
 * so the list comes back when the same number enters again, on any device.
 * This browser keeps a copy in localStorage per visit, so the page works at once
 * and survives the WhatsApp in-app browser reloading it. Each change is sent to
 * POST /api/list one at a time; if a call fails, the whole list is sent again later.
 * Admin preview: this browser only.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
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

/* ---------- server copy (customers) ---------- */

type Op =
  | { op: "add"; productId: string; qty: number | null }
  | { op: "remove"; productId: string }
  | { op: "qty"; productId: string; qty: number | null }
  | { op: "clear" }
  | { op: "replace"; items: { productId: string; qty: number | null }[] };

let remoteOwner: string | null = null;
let loaded = false;
let queue: Op[] = [];
let flushing = false;
/** A call failed: the next send is the whole list. */
let dirty = false;
let retry: ReturnType<typeof setTimeout> | null = null;

function later(fn: () => void) {
  if (retry) clearTimeout(retry);
  retry = setTimeout(() => {
    retry = null;
    fn();
  }, 10_000);
}

async function send(body: Op): Promise<"ok" | "ended" | "failed"> {
  try {
    const r = await fetch("/api/list", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.ok ? "ok" : r.status === 401 ? "ended" : "failed";
  } catch {
    return "failed";
  }
}

async function flush(): Promise<void> {
  if (flushing || !loaded || !remoteOwner) return;
  flushing = true;
  try {
    while (remoteOwner && (dirty || queue.length)) {
      const owner: string = remoteOwner;
      let body: Op;
      if (dirty) {
        body = { op: "replace", items: read(owner).map((i) => ({ productId: i.productId, qty: i.qty })) };
        queue = [];
      } else body = queue.shift()!;
      const res = await send(body);
      if (remoteOwner !== owner) break;
      if (res === "ended") {
        queue = [];
        dirty = false;
        break;
      }
      if (res === "failed") {
        dirty = true;
        later(() => void flush());
        break;
      }
      if (body.op === "replace") dirty = false;
    }
  } finally {
    flushing = false;
  }
}

function enqueue(owner: string, op: Op) {
  if (remoteOwner !== owner) return;
  // Quick +/- taps on one watch: only the latest quantity is sent.
  if (op.op === "qty") queue = queue.filter((q) => !(q.op === "qty" && q.productId === op.productId));
  queue.push(op);
  void flush();
}

/** Loads the saved list for this visit (server copy wins; anything added here before it loaded is kept). */
async function load(owner: string): Promise<void> {
  try {
    const r = await fetch("/api/list", { credentials: "same-origin", cache: "no-store" });
    if (remoteOwner !== owner) return;
    if (r.status === 401) return;
    if (!r.ok) throw new Error(String(r.status));
    const data = (await r.json()) as { items: ListItem[] };
    if (remoteOwner !== owner) return;
    const server = data.items.slice(0, MAX_LIST);
    const local = read(owner).filter((i) => !server.some((s) => s.productId === i.productId));
    const merged = [...server, ...local].slice(0, MAX_LIST);
    write(owner, merged);
    queue = [];
    dirty = local.length > 0;
    loaded = true;
    void flush();
  } catch {
    if (remoteOwner === owner) later(() => void load(owner));
  }
}

function startRemote(owner: string) {
  if (remoteOwner === owner) return;
  remoteOwner = owner;
  loaded = false;
  queue = [];
  dirty = false;
  void load(owner);
}

export function useList(owner: string | null, remote = false) {
  useEffect(() => {
    if (owner && remote) startRemote(owner);
  }, [owner, remote]);
  const sync = (op: Op) => {
    if (owner && remote) enqueue(owner, op);
  };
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
        sync({ op: "add", productId: id, qty });
        return true;
      }
      if (cur.length >= MAX_LIST) return false;
      write(owner, [...cur, { productId: id, qty, addedAt: Date.now() }]);
      sync({ op: "add", productId: id, qty });
      return true;
    },
    remove: (id: string) => {
      if (!owner) return;
      write(owner, read(owner).filter((i) => i.productId !== id));
      sync({ op: "remove", productId: id });
    },
    setQty: (id: string, qty: number | null) => {
      if (!owner) return;
      write(owner, read(owner).map((i) => (i.productId === id ? { ...i, qty } : i)));
      sync({ op: "qty", productId: id, qty });
    },
    clear: () => {
      if (!owner) return;
      write(owner, []);
      sync({ op: "clear" });
    },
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
