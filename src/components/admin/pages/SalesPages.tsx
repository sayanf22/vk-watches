"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Minus, Plus, ShoppingBag, Trash2, Undo2, UsersRound } from "lucide-react";
import { byLine, useAdminSession } from "@/lib/admin/auth";
import {
  fmtDateTime,
  lineTotal,
  nameOf,
  returnedFor,
  totalStock,
  TYPE_LABEL,
  uid,
  useDB,
  writeDB,
  type DB,
  type LineItem,
  type PaymentStatus,
  type Product,
  type Sale,
} from "@/lib/admin/db";
import { accountOfMode, postRefund, postSalePayment, returnedValue, saleNet, saleTotal } from "@/lib/admin/money";
import { formatPrice } from "@/lib/catalogue";
import { formatPhone } from "@/lib/settings";
import type { CustomerType } from "@/lib/types";
import { ADMIN_BASE } from "../nav";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Empty,
  Field,
  Modal,
  PageHeader,
  QtyInput,
  SearchBox,
  Segments,
  Select,
  Stat,
  Textarea,
  Thumb,
  toast,
  useOpenFromQuery,
} from "../ui";
import { CustomerPicker, TypeBadge } from "./customerParts";

type Range = "today" | "7" | "30" | "all";
const since = (r: Range) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (r === "today") return d.getTime();
  if (r === "7") return d.getTime() - 6 * 86_400_000;
  if (r === "30") return d.getTime() - 29 * 86_400_000;
  return 0;
};
const RANGES: { value: Range; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "all", label: "All" },
];

/** Take units from the warehouses holding the most stock first. null if there isn't enough. */
function allocate(p: Product, qty: number): { warehouseId: string; qty: number }[] | null {
  const wh = Object.entries(p.stock).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const out: { warehouseId: string; qty: number }[] = [];
  let left = qty;
  for (const [id, n] of wh) {
    if (left <= 0) break;
    const take = Math.min(n, left);
    out.push({ warehouseId: id, qty: take });
    left -= take;
  }
  return left > 0 ? null : out;
}

export function PaymentBadge({ s }: { s: Pick<Sale, "paymentStatus"> }) {
  return s.paymentStatus === "paid" ? <Badge tone="ok">Paid</Badge> : <Badge tone="warn">Not paid</Badge>;
}

/* ---------- Sales list ---------- */

export function SalesPage() {
  const db = useDB();
  const [range, setRange] = useState<Range>("30");
  const [status, setStatus] = useState<"all" | PaymentStatus>("all");
  const [q, setQ] = useState("");
  const [isNew, setIsNew] = useOpenFromQuery();
  const [view, setView] = useState<string | null>(null);
  const [returnFor, setReturnFor] = useState<string | null>(null);

  const inRange = useMemo(() => (db ? db.sales.filter((x) => x.at >= since(range)) : []), [db, range]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return inRange
      .filter((x) => status === "all" || x.paymentStatus === status)
      .filter((x) => !s || `${x.no} ${x.customerName} ${x.mobile}`.toLowerCase().includes(s))
      .sort((a, b) => b.at - a.at);
  }, [inRange, status, q]);

  if (!db) return null;
  const net = (s: Sale) => saleNet(db, s);
  const total = inRange.reduce((a, s) => a + net(s), 0);
  const unpaid = inRange.filter((s) => s.paymentStatus === "unpaid").reduce((a, s) => a + net(s), 0);
  const units = inRange.reduce((a, s) => a + s.items.reduce((b, i) => b + i.qty, 0), 0);
  const viewSale = db.sales.find((s) => s.id === view) ?? null;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Sales"
        description="Every sale, with who bought, what, and whether it is paid. Stock and Money Manager update by themselves."
        actions={
          <Button onClick={() => setIsNew(true)}>
            <Plus className="size-4" aria-hidden /> Record sale
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label="Sales value" value={formatPrice(total)} hint={`${inRange.length} ${inRange.length === 1 ? "sale" : "sales"}`} tone="dark" />
        <Stat label="Paid" value={formatPrice(total - unpaid)} />
        <Stat label="Not paid" value={formatPrice(unpaid)} tone={unpaid ? "accent" : "plain"} />
        <Stat label="Watches sold" value={units} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search customer, mobile or sale no." className="sm:max-w-sm sm:flex-1" />
        <div className="flex flex-wrap gap-2">
          <Segments value={range} onChange={setRange} options={RANGES} />
          <Segments
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All" },
              { value: "paid", label: "Paid" },
              { value: "unpaid", label: "Not paid", count: inRange.filter((s) => s.paymentStatus === "unpaid").length },
            ]}
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {list.length === 0 ? (
          <Empty title="No sales found">Try another period, or record a sale.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setView(s.id)}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-3 text-left transition-colors hover:bg-paper/60 sm:grid-cols-[5.5rem_minmax(0,1.2fr)_minmax(0,1.6fr)_auto_7rem] sm:gap-x-4 sm:px-5"
                >
                  <span className="col-span-2 flex items-center gap-2 sm:col-span-1 sm:block">
                    <span className="block text-sm font-extrabold">#{s.no}</span>
                    <span className="block text-xs font-semibold text-slate">{fmtDateTime(s.at)}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{s.customerName}</span>
                    <span className="block text-xs font-semibold text-slate">{TYPE_LABEL[s.customerType]}</span>
                  </span>
                  <span className="order-last col-span-2 truncate text-xs font-semibold text-slate sm:order-none sm:col-span-1 sm:text-sm">
                    {s.items.map((i) => `${db.products.find((p) => p.id === i.productId)?.name ?? "Deleted"} × ${i.qty}`).join(", ")}
                  </span>
                  <span className="justify-self-end sm:order-none"><PaymentBadge s={s} /></span>
                  <span className="justify-self-end text-sm font-extrabold sm:text-right">{formatPrice(net(s))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isNew && <SaleForm onClose={() => setIsNew(false)} />}
      {viewSale && (
        <SaleView
          key={viewSale.id}
          sale={viewSale}
          db={db}
          onClose={() => setView(null)}
          onReturn={() => {
            setReturnFor(viewSale.id);
            setView(null);
          }}
        />
      )}
      {returnFor && <ReturnForm saleId={returnFor} onClose={() => setReturnFor(null)} />}
    </div>
  );
}

/* ---------- One sale ---------- */

function SaleView({ sale, db, onClose, onReturn }: { sale: Sale; db: DB; onClose: () => void; onReturn: () => void }) {
  const router = useRouter();
  const me = useAdminSession();
  const back = db.returns.filter((r) => r.saleId === sale.id);
  const net = saleNet(db, sale);
  const modes = db.paymentModes.filter((m) => m.active && accountOfMode(db, m.id));
  const [modeId, setModeId] = useState(modes[0]?.id ?? "");
  const [ask, setAsk] = useState(false);
  const mode = db.paymentModes.find((m) => m.id === modeId);
  const account = db.accounts.find((a) => a.id === accountOfMode(db, modeId));

  const markPaid = () => {
    writeDB((d) => {
      const s = d.sales.find((x) => x.id === sale.id)!;
      if (s.paymentStatus === "paid") return false;
      s.paymentStatus = "paid";
      s.paymentModeId = modeId;
      s.paidAt = Date.now();
      postSalePayment(d, s, s.paidAt, me ? byLine(me) : "");
    });
    toast(`Sale #${sale.no} marked as paid`);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Sale #${sale.no}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button variant="secondary" onClick={onReturn}>
            <Undo2 className="size-4" aria-hidden /> Record return
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-2xl bg-paper/70 p-3">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-extrabold">{sale.customerName}</span>
              <TypeBadge type={sale.customerType} />
            </span>
            <span className="block text-xs font-semibold text-slate">
              {sale.mobile ? formatPhone(sale.mobile) : "No mobile"} · {fmtDateTime(sale.at)} · {sale.by}
            </span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => router.push(`${ADMIN_BASE}/customers?c=${sale.customerId}`)}>
            <UsersRound className="size-4" aria-hidden /> History
          </Button>
        </div>

        <ul className="divide-y divide-line rounded-2xl border border-line">
          {sale.items.map((i, k) => {
            const p = db.products.find((x) => x.id === i.productId);
            return (
              <li key={k} className="flex items-center gap-3 px-3 py-2.5">
                <Thumb src={p?.photos[0]} className="size-11" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{p?.name ?? "Deleted product"}</span>
                  <span className="block text-xs font-semibold text-slate">
                    {i.qty} × {formatPrice(i.rate)} · {nameOf(db.warehouses, i.warehouseId)}
                  </span>
                </span>
                <span className="text-sm font-extrabold">{formatPrice(i.qty * i.rate)}</span>
              </li>
            );
          })}
        </ul>

        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="font-semibold text-slate">Sale total</dt><dd className="font-bold">{formatPrice(saleTotal(sale))}</dd></div>
          {back.length > 0 && (
            <div className="flex justify-between"><dt className="font-semibold text-slate">Returned ({back.map((r) => `#R${r.no}`).join(", ")})</dt><dd className="font-bold text-[#8c1d18]">− {formatPrice(returnedValue(db, sale.id))}</dd></div>
          )}
          <div className="flex justify-between text-base"><dt className="font-extrabold">Amount</dt><dd className="font-extrabold">{formatPrice(net)}</dd></div>
        </dl>

        {sale.paymentStatus === "paid" ? (
          <div className="flex items-center gap-3 rounded-2xl bg-[#e6f6ee] p-3 text-[#14532d]">
            <Check className="size-5 shrink-0" aria-hidden />
            <span className="text-sm font-bold">
              Paid by {sale.paymentModeId ? nameOf(db.paymentModes, sale.paymentModeId) : "-"}
              {sale.paidAt ? ` on ${fmtDateTime(sale.paidAt)}` : ""}
              <span className="block text-xs font-semibold">
                Recorded in {db.accounts.find((a) => a.id === accountOfMode(db, sale.paymentModeId))?.name ?? "Money Manager"}
              </span>
            </span>
          </div>
        ) : net <= 0 ? (
          <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">Everything on this sale was returned, so nothing is due.</p>
        ) : (
          <div className="rounded-2xl border border-[#ffe2ad] bg-[#fff9ec] p-3">
            <p className="text-sm font-extrabold text-[#7a4b00]">Not paid · {formatPrice(net)} due</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
              <Select value={modeId} onChange={(e) => setModeId(e.target.value)} aria-label="Paid by">
                {modes.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
              <Button onClick={() => setAsk(true)} disabled={!modeId}>
                <Check className="size-4" aria-hidden /> Mark as paid
              </Button>
            </div>
          </div>
        )}
        {sale.note && <p className="rounded-2xl bg-paper px-4 py-3 text-sm">{sale.note}</p>}
      </div>
      <ConfirmDialog open={ask} title={`Mark sale #${sale.no} as paid?`} confirmLabel="Yes, mark as paid" onClose={() => setAsk(false)} onConfirm={markPaid}>
        <p className="text-sm text-slate">
          {formatPrice(net)} paid by {mode?.name} will be added to <b className="text-ink">{account?.name}</b> in Money Manager. This can&apos;t be added twice.
        </p>
      </ConfirmDialog>
    </Modal>
  );
}

/* ---------- Record a sale ---------- */

interface CartLine { productId: string; qty: number; rate?: number }

export interface SaleSeed { customerId?: string; items?: { productId: string; qty: number }[] }

export function SaleForm({ initial, onClose }: { initial?: SaleSeed; onClose: () => void }) {
  const db = useDB()!;
  const me = useAdminSession();
  const [customerId, setCustomerId] = useState<string | null>(initial?.customerId ?? null);
  const customer = db.customers.find((c) => c.id === customerId);
  const type: CustomerType = customer?.type ?? "regular";
  const skipped = (initial?.items ?? []).filter((i) => {
    const p = db.products.find((x) => x.id === i.productId);
    return !p || totalStock(p) <= 0;
  }).length;
  const [cart, setCart] = useState<CartLine[]>(() =>
    (initial?.items ?? [])
      .map((i) => ({ productId: i.productId, qty: i.qty }))
      .filter((i) => {
        const p = db.products.find((x) => x.id === i.productId);
        return p && totalStock(p) > 0;
      })
      .map((i) => ({ ...i, qty: Math.min(i.qty, totalStock(db.products.find((x) => x.id === i.productId)!)) })),
  );
  const [q, setQ] = useState("");
  const [brandId, setBrandId] = useState("");
  const [status, setStatus] = useState<PaymentStatus>("paid");
  const payModes = db.paymentModes.filter((m) => m.active && accountOfMode(db, m.id));
  const [modeId, setModeId] = useState(payModes[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [pane, setPane] = useState<"products" | "order">("products");
  const [tried, setTried] = useState(false);

  const product = (id: string) => db.products.find((p) => p.id === id)!;
  const rateOf = (l: CartLine) => l.rate ?? product(l.productId).prices[type];
  const inCart = (id: string) => cart.find((l) => l.productId === id);
  const total = cart.reduce((a, l) => a + l.qty * rateOf(l), 0);
  const pieces = cart.reduce((a, l) => a + l.qty, 0);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return db.products
      .filter((p) => !p.hidden)
      .filter((p) => !brandId || p.brandId === brandId)
      .filter((p) => !s || `${p.name} ${p.code} ${nameOf(db.brands, p.brandId)}`.toLowerCase().includes(s))
      .sort((a, b) => Number(totalStock(a) === 0) - Number(totalStock(b) === 0) || a.name.localeCompare(b.name));
  }, [db.products, db.brands, q, brandId]);

  const setQty = (id: string, qty: number) => {
    const max = totalStock(product(id));
    setCart((c) => (qty <= 0 ? c.filter((l) => l.productId !== id) : c.map((l) => (l.productId === id ? { ...l, qty: Math.min(max, qty) } : l))));
  };
  const add = (p: Product) => {
    if (totalStock(p) <= 0) return;
    setCart((c) => (c.some((l) => l.productId === p.id) ? c : [...c, { productId: p.id, qty: 1 }]));
  };

  const lineErr = (l: CartLine) => {
    const left = totalStock(product(l.productId));
    if (l.qty > left) return `Only ${left} in stock.`;
    if (rateOf(l) <= 0) return "Enter the rate.";
    return null;
  };
  const errs = {
    customer: !customer ? "Pick the customer first." : null,
    items: cart.length === 0 ? "Add at least one watch." : cart.some((l) => lineErr(l)) ? "Fix the watches marked in red." : null,
    mode: status === "paid" && !modeId ? "Pick how it was paid." : null,
  };
  const ok = !errs.customer && !errs.items && !errs.mode;
  const account = db.accounts.find((a) => a.id === accountOfMode(db, modeId));

  const save = () => {
    setTried(true);
    if (!ok || !customer) {
      setPane("order");
      return;
    }
    let no = 0;
    let failed: string | null = null;
    writeDB((d) => {
      const now = Date.now();
      const by = me ? byLine(me) : "";
      const items: LineItem[] = [];
      for (const l of cart) {
        const p = d.products.find((x) => x.id === l.productId);
        const parts = p ? allocate(p, l.qty) : null;
        if (!p || !parts) {
          failed = p?.name ?? "A watch";
          return false;
        }
        for (const part of parts) items.push({ productId: p.id, warehouseId: part.warehouseId, qty: part.qty, rate: l.rate ?? p.prices[type] });
      }
      d.counters.sale += 1;
      no = d.counters.sale;
      const sale: Sale = {
        id: uid(), no, at: now, customerId: customer.id, customerName: customer.name, mobile: customer.mobile, customerType: type, items,
        paymentStatus: status, paymentModeId: status === "paid" ? modeId : null, paidAt: status === "paid" ? now : undefined, note: note.trim(), by,
      };
      d.sales.unshift(sale);
      for (const i of items) {
        const p = d.products.find((x) => x.id === i.productId)!;
        p.stock[i.warehouseId] = (p.stock[i.warehouseId] ?? 0) - i.qty;
        d.moves.unshift({ id: uid(), at: now, productId: p.id, warehouseId: i.warehouseId, qty: -i.qty, reason: "sale", by, note: `Sale #${no}` });
      }
      postSalePayment(d, sale, now, by);
    });
    if (failed) return toast(`${failed} doesn't have enough stock now. Check the quantities.`, "bad");
    toast(`Sale #${no} saved${status === "unpaid" ? " as Not paid" : ""}`);
    onClose();
  };

  const brands = db.brands.filter((b) => db.products.some((p) => p.brandId === b.id && !p.hidden));

  return (
    <Modal
      open
      size="full"
      flush
      onClose={onClose}
      title="Record sale"
      footer={
        <>
          <span className="mr-auto min-w-0 leading-tight">
            <span className="block text-[0.7rem] font-bold uppercase tracking-[0.1em] text-slate">
              {pieces} {pieces === 1 ? "watch" : "watches"}
            </span>
            <span className="block text-lg font-extrabold">{formatPrice(total)}</span>
          </span>
          <Button variant="secondary" onClick={onClose} className="max-sm:hidden">Cancel</Button>
          {pane === "products" && (
            <Button onClick={() => setPane("order")} className="lg:hidden">
              Review order <ArrowRight className="size-4" aria-hidden />
            </Button>
          )}
          <Button onClick={save} className={pane === "products" ? "max-lg:hidden" : ""}>
            <Check className="size-4" aria-hidden /> Save sale
          </Button>
        </>
      }
    >
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b border-line px-3 py-2 lg:hidden">
          <Segments
            value={pane}
            onChange={setPane}
            options={[
              { value: "products", label: "Watches" },
              { value: "order", label: "Order", count: pieces },
            ]}
          />
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          {/* Products */}
          <section className={`flex min-h-0 flex-col ${pane === "products" ? "" : "hidden lg:flex"}`} aria-label="Watches">
            <div className="shrink-0 space-y-2 border-b border-line px-3 py-3 sm:px-5">
              <SearchBox value={q} onChange={setQ} placeholder="Search watch, code or brand" />
              <div className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:-mx-5 sm:px-5">
                <div className="flex w-max gap-1.5">
                  {[{ id: "", name: "All brands" }, ...brands].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={brandId === b.id}
                      onClick={() => setBrandId(b.id)}
                      className={`h-8 rounded-full border px-3 text-[0.8rem] font-bold transition-colors ${brandId === b.id ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-slate/50"}`}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
              {visible.length === 0 ? (
                <Empty title="No watch matches">Try another name, code or brand.</Empty>
              ) : (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
                  {visible.map((p) => (
                    <ProductTile key={p.id} p={p} line={inCart(p.id)} price={p.prices[type]} brand={nameOf(db.brands, p.brandId)} onAdd={() => add(p)} onQty={(n) => setQty(p.id, n)} />
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Order */}
          <section className={`min-h-0 overflow-y-auto overscroll-contain border-line bg-paper/40 p-3 sm:p-5 lg:border-l ${pane === "order" ? "" : "hidden lg:block"}`} aria-label="Order">
            <div className="flex flex-col gap-5">
              <div>
                <p className="mb-2 text-sm font-extrabold">1. Customer</p>
                <CustomerPicker value={customerId} onChange={(id) => { setCustomerId(id); setCart((c) => c.map((l) => ({ ...l, rate: undefined }))); }} />
                {tried && errs.customer && <p className="mt-1.5 text-sm font-semibold text-[#b3261e]">{errs.customer}</p>}
                {customer && <p className="mt-1.5 text-xs font-semibold text-slate">Rates follow the {TYPE_LABEL[type].toLowerCase()} price list. You can change a rate below.</p>}
              </div>

              <div>
                <p className="mb-2 text-sm font-extrabold">2. Watches {cart.length > 0 && <span className="font-semibold text-slate">({pieces})</span>}</p>
                {skipped > 0 && (
                  <p className="mb-2 rounded-xl bg-[#fff4e0] px-3 py-2 text-xs font-semibold text-[#7a4b00]">
                    {skipped} {skipped === 1 ? "watch from that order is" : "watches from that order are"} sold out and left out.
                  </p>
                )}
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-4 py-6 text-center">
                    <ShoppingBag className="size-6 text-slate" aria-hidden />
                    <p className="text-sm font-semibold text-slate">Tap watches on the left to add them.</p>
                    <Button size="sm" variant="secondary" className="lg:hidden" onClick={() => setPane("products")}>Browse watches</Button>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {cart.map((l) => {
                      const p = product(l.productId);
                      const err = tried || l.qty > totalStock(p) ? lineErr(l) : null;
                      const parts = allocate(p, l.qty);
                      return (
                        <li key={l.productId} className="rounded-2xl border border-line bg-white p-2.5">
                          <div className="flex items-center gap-2.5">
                            <Thumb src={p.photos[0]} className="size-11" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-bold">{p.name}</span>
                              <span className="block truncate text-xs font-semibold text-slate">{nameOf(db.brands, p.brandId)} · {p.code}</span>
                            </span>
                            <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setQty(p.id, 0)} className="flex size-8 items-center justify-center rounded-full text-slate hover:bg-paper hover:text-ink">
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-line p-0.5">
                              <button type="button" aria-label="One less" onClick={() => setQty(p.id, l.qty - 1)} className="flex size-8 items-center justify-center rounded-full hover:bg-paper"><Minus className="size-4" aria-hidden /></button>
                              <span className="w-8 text-center text-sm font-extrabold">{l.qty}</span>
                              <button type="button" aria-label="One more" onClick={() => setQty(p.id, l.qty + 1)} disabled={l.qty >= totalStock(p)} className="flex size-8 items-center justify-center rounded-full bg-ink text-paper disabled:opacity-30"><Plus className="size-4" aria-hidden /></button>
                            </span>
                            <label className="flex items-center gap-1 rounded-full border border-line px-3 text-sm font-bold focus-within:border-ink">
                              ₹
                              <input
                                aria-label={`Rate for ${p.name}`}
                                value={String(rateOf(l))}
                                inputMode="numeric"
                                onChange={(e) => {
                                  const n = Number(e.target.value.replace(/\D/g, "").slice(0, 8)) || 0;
                                  setCart((c) => c.map((x) => (x.productId === p.id ? { ...x, rate: n } : x)));
                                }}
                                className="h-8 w-16 bg-transparent text-right outline-none"
                              />
                            </label>
                            <span className="ml-auto text-sm font-extrabold">{formatPrice(l.qty * rateOf(l))}</span>
                          </div>
                          {parts && parts.length > 0 && (
                            <p className="mt-1.5 text-[0.7rem] font-semibold text-slate">
                              From {parts.map((x) => `${nameOf(db.warehouses, x.warehouseId)} (${x.qty})`).join(", ")}
                            </p>
                          )}
                          {err && <p className="mt-1 text-xs font-semibold text-[#b3261e]">{err}</p>}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {tried && errs.items && cart.length === 0 && <p className="mt-1.5 text-sm font-semibold text-[#b3261e]">{errs.items}</p>}
              </div>

              <div>
                <p className="mb-2 text-sm font-extrabold">3. Payment</p>
                <Segments
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "paid", label: "Paid" },
                    { value: "unpaid", label: "Not paid" },
                  ]}
                />
                {status === "paid" ? (
                  <div className="mt-2 space-y-1.5">
                    <Select value={modeId} onChange={(e) => setModeId(e.target.value)} aria-label="Paid by">
                      <option value="">How was it paid?</option>
                      {payModes.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </Select>
                    {account && <p className="text-xs font-semibold text-slate">{formatPrice(total)} goes into {account.name} in Money Manager.</p>}
                    {tried && errs.mode && <p className="text-sm font-semibold text-[#b3261e]">{errs.mode}</p>}
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl bg-[#fff4e0] px-3 py-2 text-xs font-semibold text-[#7a4b00]">
                    Saved as Not paid. No money is recorded until you mark it paid from the sale.
                  </p>
                )}
              </div>

              <Field label="Note (optional)">
                <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} className="min-h-14" placeholder="e.g. Bill no., delivery to shop" />
              </Field>
            </div>
          </section>
        </div>
      </div>
    </Modal>
  );
}

function ProductTile({
  p,
  line,
  price,
  brand,
  onAdd,
  onQty,
}: {
  p: Product;
  line?: CartLine;
  price: number;
  brand: string;
  onAdd: () => void;
  onQty: (n: number) => void;
}) {
  const stock = totalStock(p);
  const out = stock <= 0;
  return (
    <li className={`relative overflow-hidden rounded-2xl border bg-white transition-colors ${line ? "border-ink" : "border-line"} ${out ? "opacity-60" : ""}`}>
      <button type="button" onClick={onAdd} disabled={out || !!line} className="block w-full text-left disabled:cursor-default" aria-label={out ? `${p.name}, sold out` : `Add ${p.name}`}>
        <span className="relative block aspect-square overflow-hidden bg-paper">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.photos[0]} alt="" className={`size-full object-cover ${out ? "grayscale" : ""}`} draggable={false} loading="lazy" />
          {out && <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[0.6rem] font-extrabold uppercase text-paper">Sold out</span>}
          {line && (
            <span className="absolute left-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-ink text-paper">
              <Check className="size-3.5" strokeWidth={3} aria-hidden />
            </span>
          )}
        </span>
        <span className="block px-2.5 pb-2 pt-1.5">
          <span className="block truncate text-[0.62rem] font-bold uppercase tracking-[0.1em] text-slate">{brand}</span>
          <span className="block truncate text-[0.82rem] font-bold">{p.name}</span>
          <span className="mt-0.5 flex items-baseline justify-between gap-1">
            <span className="text-[0.82rem] font-extrabold">{formatPrice(price)}</span>
            <span className="text-[0.66rem] font-semibold text-slate">{out ? "0 left" : `${stock} in stock`}</span>
          </span>
        </span>
      </button>
      {line ? (
        <span className="flex items-center justify-between gap-1 border-t border-line bg-paper/60 px-1.5 py-1">
          <button type="button" aria-label="One less" onClick={() => onQty(line.qty - 1)} className="flex size-8 items-center justify-center rounded-full bg-white shadow-sm"><Minus className="size-4" aria-hidden /></button>
          <span className="text-sm font-extrabold">{line.qty}</span>
          <button type="button" aria-label="One more" onClick={() => onQty(line.qty + 1)} disabled={line.qty >= stock} className="flex size-8 items-center justify-center rounded-full bg-ink text-paper disabled:opacity-30"><Plus className="size-4" aria-hidden /></button>
        </span>
      ) : null}
    </li>
  );
}

/* ---------- Goods returns ---------- */

export function ReturnsPage() {
  const db = useDB();
  const [isNew, setIsNew] = useOpenFromQuery();
  const [range, setRange] = useState<Range>("30");
  if (!db) return null;
  const list = [...db.returns].filter((r) => r.at >= since(range)).sort((a, b) => b.at - a.at);
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Goods returns"
        description="When a customer brings watches back. Stock goes back up, and if the sale was paid the refund is recorded in Money Manager."
        actions={
          <Button onClick={() => setIsNew(true)}>
            <Plus className="size-4" aria-hidden /> Record return
          </Button>
        }
      />
      <Segments value={range} onChange={setRange} options={RANGES} />
      <Card>
        {list.length === 0 ? (
          <Empty title="No returns in this period" />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => {
              const sale = db.sales.find((s) => s.id === r.saleId);
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold">Return #R{r.no}</span>
                      <Badge>Sale #{sale?.no ?? "?"}</Badge>
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold text-slate">
                      {sale?.customerName} · {r.items.map((i) => `${db.products.find((p) => p.id === i.productId)?.name ?? "Deleted"} × ${i.qty}`).join(", ")}
                    </span>
                    <span className="block text-xs font-semibold text-slate">
                      {fmtDateTime(r.at)} · {r.reason || "No reason"} · {r.refundModeId ? `refund by ${nameOf(db.paymentModes, r.refundModeId)}` : "no refund (sale not paid)"}
                    </span>
                  </span>
                  <span className="text-base font-extrabold">{formatPrice(lineTotal(r.items))}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {isNew && <ReturnForm onClose={() => setIsNew(false)} />}
    </div>
  );
}

function ReturnForm({ saleId, onClose }: { saleId?: string; onClose: () => void }) {
  const db = useDB()!;
  const me = useAdminSession();
  const [sid, setSid] = useState(saleId ?? "");
  const [find, setFind] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [backTo, setBackTo] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const sale = db.sales.find((s) => s.id === sid);
  const [pm, setPm] = useState(() => db.sales.find((s) => s.id === saleId)?.paymentModeId ?? db.paymentModes.find((m) => m.active)?.id ?? "");
  const already = sale ? returnedFor(db, sale.id) : {};
  const keyOf = (i: LineItem) => `${i.productId}|${i.warehouseId}`;
  const paid = sale?.paymentStatus === "paid";
  const refundModes = db.paymentModes.filter((m) => accountOfMode(db, m.id) && (m.active || m.id === sale?.paymentModeId));

  const matches = useMemo(() => {
    const s = find.trim().toLowerCase().replace(/^#/, "");
    return [...db.sales]
      .filter((x) => !s || `${x.no} ${x.customerName} ${x.mobile}`.toLowerCase().includes(s))
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
  }, [db.sales, find]);

  const lines: LineItem[] = sale
    ? sale.items
        .map((i) => ({ productId: i.productId, warehouseId: backTo[keyOf(i)] ?? i.warehouseId, qty: qty[keyOf(i)] ?? 0, rate: i.rate }))
        .filter((i) => i.qty > 0)
    : [];
  const refund = lineTotal(lines);
  const err = !sale ? "Pick the sale." : lines.length === 0 ? "Pick at least one watch that came back." : paid && !pm ? "Pick how you refunded." : null;

  const save = () => {
    if (err || !sale) return;
    const by = me ? byLine(me) : "";
    let no = 0;
    writeDB((d) => {
      d.counters.ret += 1;
      no = d.counters.ret;
      const now = Date.now();
      const s = d.sales.find((x) => x.id === sale.id)!;
      const ret = { id: uid(), no, at: now, saleId: sale.id, items: lines, reason: reason.trim(), refundModeId: s.paymentStatus === "paid" ? pm : "", by };
      d.returns.unshift(ret);
      for (const i of lines) {
        const p = d.products.find((x) => x.id === i.productId);
        if (!p) continue;
        p.stock[i.warehouseId] = (p.stock[i.warehouseId] ?? 0) + i.qty;
        d.moves.unshift({ id: uid(), at: now, productId: p.id, warehouseId: i.warehouseId, qty: i.qty, reason: "return", by, note: `Return #R${no}` });
      }
      postRefund(d, ret, s);
    });
    toast(`Return #R${no} saved. Stock added back${paid ? " and the refund recorded" : ""}.`);
    onClose();
  };

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title="Record goods return"
      footer={
        <>
          <span className="mr-auto text-base font-extrabold">{paid ? "Refund" : "Reduces due"} {formatPrice(refund)}</span>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!err}>Save return</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {!sale ? (
          <section>
            <p className="text-sm font-bold">Which sale?</p>
            <SearchBox value={find} onChange={setFind} placeholder="Sale no., customer name or mobile" className="mt-2" />
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {matches.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => { setSid(s.id); setPm(s.paymentModeId ?? pm); }} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-paper">
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">#{s.no} · {s.customerName}</span>
                      <span className="block text-xs font-semibold text-slate">{fmtDateTime(s.at)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-0.5">
                      <span className="text-sm font-extrabold">{formatPrice(lineTotal(s.items))}</span>
                      <PaymentBadge s={s} />
                    </span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && <li className="px-4 py-3 text-sm text-slate">No sale found.</li>}
            </ul>
          </section>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3">
              <span>
                <span className="block text-sm font-bold">Sale #{sale.no} · {sale.customerName}</span>
                <span className="block text-xs font-semibold text-slate">{fmtDateTime(sale.at)}</span>
              </span>
              {!saleId && (
                <Button size="sm" variant="secondary" onClick={() => { setSid(""); setQty({}); }}>
                  Change
                </Button>
              )}
            </div>
            <section className="flex flex-col gap-3">
              <p className="text-sm font-bold">What came back?</p>
              {sale.items.map((i) => {
                const k = keyOf(i);
                const p = db.products.find((x) => x.id === i.productId);
                const max = i.qty - (already[k] ?? 0);
                return (
                  <div key={k} className="rounded-2xl border border-line p-3">
                    <div className="flex items-center gap-3">
                      <Thumb src={p?.photos[0]} className="size-11" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{p?.name ?? "Deleted product"}</span>
                        <span className="block text-xs font-semibold text-slate">
                          Sold {i.qty} at {formatPrice(i.rate)}{already[k] ? ` · ${already[k]} already returned` : ""}
                        </span>
                      </span>
                    </div>
                    {max > 0 && p ? (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={`Units back (max ${max})`}>
                          <QtyInput min={0} max={max} value={String(qty[k] ?? 0)} onChange={(v) => setQty({ ...qty, [k]: Math.min(max, Math.max(0, Number(v) || 0)) })} />
                        </Field>
                        <Field label="Put back in">
                          <Select value={backTo[k] ?? i.warehouseId} onChange={(e) => setBackTo({ ...backTo, [k]: e.target.value })}>
                            {db.warehouses.map((w) => (
                              <option key={w.id} value={w.id}>{w.name}</option>
                            ))}
                          </Select>
                        </Field>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm font-semibold text-slate">Nothing left to return.</p>
                    )}
                  </div>
                );
              })}
            </section>
            {paid ? (
              <Field label="Refunded by" hint="The refund is taken out of this mode's account in Money Manager.">
                <Select value={pm} onChange={(e) => setPm(e.target.value)}>
                  <option value="">Pick a payment mode</option>
                  {refundModes.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p className="rounded-2xl bg-[#fff4e0] px-4 py-3 text-sm font-semibold text-[#7a4b00]">
                This sale is Not paid, so no money is refunded. The returned amount comes off what the customer owes.
              </p>
            )}
            <Field label="Reason (optional)">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 120))} className="min-h-14" placeholder="e.g. Not working, wrong model" />
            </Field>
          </>
        )}
        {sale && err && lines.length === 0 && <p className="text-sm font-semibold text-slate">{err}</p>}
      </div>
    </Modal>
  );
}
