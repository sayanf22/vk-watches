"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Undo2 } from "lucide-react";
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
  type Sale,
} from "@/lib/admin/db";
import { formatPrice } from "@/lib/catalogue";
import { digits10, formatPhone } from "@/lib/settings";
import type { CustomerType } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchBox,
  Segments,
  Select,
  Stat,
  TableWrap,
  tdCls,
  Textarea,
  thCls,
  Thumb,
  toast,
  useOpenFromQuery,
} from "../ui";
import { QtyInput } from "./StockPage";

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

/* ---------- Sales ---------- */

export function SalesPage() {
  const db = useDB();
  const [range, setRange] = useState<Range>("30");
  const [q, setQ] = useState("");
  const [isNew, setIsNew] = useOpenFromQuery();
  const [view, setView] = useState<Sale | null>(null);
  const [returnFor, setReturnFor] = useState<Sale | null>(null);

  const list = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    const t0 = since(range);
    return [...db.sales]
      .filter((x) => x.at >= t0)
      .filter((x) => !s || `${x.no} ${x.customerName} ${x.mobile}`.toLowerCase().includes(s))
      .sort((a, b) => b.at - a.at);
  }, [db, q, range]);

  if (!db) return null;
  const total = list.reduce((a, s) => a + lineTotal(s.items), 0);
  const units = list.reduce((a, s) => a + s.items.reduce((b, i) => b + i.qty, 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sales"
        description="Record every sale here. Stock goes down by itself."
        actions={
          <Button onClick={() => setIsNew(true)}>
            <Plus className="size-4" aria-hidden /> Record sale
          </Button>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, mobile or sale no." className="sm:max-w-sm sm:flex-1" />
        <Segments value={range} onChange={setRange} options={RANGES} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total" value={formatPrice(total)} tone="dark" />
        <Stat label="Sales" value={list.length} />
        <Stat label="Watches sold" value={units} />
      </div>
      <Card className="overflow-hidden">
        {list.length === 0 ? (
          <Empty title="No sales in this period" />
        ) : (
          <TableWrap>
            <table className="w-full min-w-[46rem]">
              <thead className="border-b border-line bg-paper/60">
                <tr>
                  <th className={thCls}>Sale</th>
                  <th className={thCls}>Customer</th>
                  <th className={thCls}>Watches</th>
                  <th className={thCls}>Paid by</th>
                  <th className={`${thCls} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((s) => (
                  <tr key={s.id} onClick={() => setView(s)} className="cursor-pointer hover:bg-paper/60">
                    <td className={tdCls}>
                      <span className="block font-bold">#{s.no}</span>
                      <span className="block whitespace-nowrap text-xs font-semibold text-slate">{fmtDateTime(s.at)}</span>
                    </td>
                    <td className={tdCls}>
                      <span className="block font-bold">{s.customerName}</span>
                      <span className="block text-xs font-semibold text-slate">{TYPE_LABEL[s.customerType]}</span>
                    </td>
                    <td className={tdCls}>{s.items.map((i) => `${db.products.find((p) => p.id === i.productId)?.name ?? "Deleted"} × ${i.qty}`).join(", ")}</td>
                    <td className={tdCls}>{nameOf(db.paymentModes, s.paymentModeId)}</td>
                    <td className={`${tdCls} text-right font-extrabold`}>{formatPrice(lineTotal(s.items))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {isNew && <SaleForm onClose={() => setIsNew(false)} />}
      {view && (
        <SaleView
          sale={view}
          db={db}
          onClose={() => setView(null)}
          onReturn={() => {
            setReturnFor(view);
            setView(null);
          }}
        />
      )}
      {returnFor && <ReturnForm saleId={returnFor.id} onClose={() => setReturnFor(null)} />}
    </div>
  );
}

function SaleView({ sale, db, onClose, onReturn }: { sale: Sale; db: DB; onClose: () => void; onReturn: () => void }) {
  const back = db.returns.filter((r) => r.saleId === sale.id);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Sale #${sale.no}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={onReturn}>
            <Undo2 className="size-4" aria-hidden /> Record return
          </Button>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="font-semibold text-slate">Customer</dt>
          <dd className="font-bold">{sale.customerName}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate">Mobile</dt>
          <dd className="font-bold">{sale.mobile ? formatPhone(sale.mobile) : "-"}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate">Type</dt>
          <dd className="font-bold">{TYPE_LABEL[sale.customerType]}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate">Paid by</dt>
          <dd className="font-bold">{nameOf(db.paymentModes, sale.paymentModeId)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="font-semibold text-slate">Recorded</dt>
          <dd className="font-bold">{fmtDateTime(sale.at)} by {sale.by}</dd>
        </div>
      </dl>
      <ul className="mt-5 divide-y divide-line rounded-2xl border border-line">
        {sale.items.map((i, k) => {
          const p = db.products.find((x) => x.id === i.productId);
          return (
            <li key={k} className="flex items-center gap-3 px-4 py-3">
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
      <p className="mt-4 flex justify-between text-lg font-extrabold">
        <span>Total</span>
        <span>{formatPrice(lineTotal(sale.items))}</span>
      </p>
      {sale.note && <p className="mt-3 rounded-2xl bg-paper px-4 py-3 text-sm">{sale.note}</p>}
      {back.length > 0 && (
        <p className="mt-3 text-sm font-semibold text-[#7a4b00]">
          Returns: {back.map((r) => `#R${r.no} (${formatPrice(lineTotal(r.items))})`).join(", ")}
        </p>
      )}
    </Modal>
  );
}

function SaleForm({ onClose }: { onClose: () => void }) {
  const db = useDB()!;
  const me = useAdminSession();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [type, setType] = useState<CustomerType>("regular");
  const [items, setItems] = useState<LineItem[]>([]);
  const [pm, setPm] = useState(db.paymentModes.find((m) => m.active)?.id ?? "");
  const [note, setNote] = useState("");
  const [pick, setPick] = useState("");
  const [tried, setTried] = useState(false);

  const product = (id: string) => db.products.find((p) => p.id === id)!;
  const used = (pid: string, wh: string, except: number) =>
    items.reduce((a, i, k) => (k !== except && i.productId === pid && i.warehouseId === wh ? a + i.qty : a), 0);

  const changeType = (t: CustomerType) => {
    setType(t);
    setItems((xs) => xs.map((i) => ({ ...i, rate: product(i.productId).prices[t] })));
  };
  const add = (pid: string) => {
    const p = product(pid);
    const best = [...db.warehouses].sort((a, b) => (p.stock[b.id] ?? 0) - (p.stock[a.id] ?? 0))[0];
    setItems((xs) => [...xs, { productId: pid, warehouseId: best.id, qty: 1, rate: p.prices[type] }]);
    setPick("");
  };
  const set = (k: number, patch: Partial<LineItem>) => setItems((xs) => xs.map((i, j) => (j === k ? { ...i, ...patch } : i)));

  const itemErr = (i: LineItem, k: number) => {
    const have = (product(i.productId).stock[i.warehouseId] ?? 0) - used(i.productId, i.warehouseId, k);
    if (i.qty <= 0) return "Enter quantity.";
    if (i.qty > have) return `Only ${Math.max(0, have)} in ${nameOf(db.warehouses, i.warehouseId)}.`;
    if (i.rate <= 0) return "Enter the rate.";
    return null;
  };
  const errs = {
    name: name.trim().length < 2 ? "Enter the customer name." : null,
    mobile: mobile && digits10(mobile).length !== 10 ? "Enter 10 digits or leave it empty." : null,
    items: items.length === 0 ? "Add at least one watch." : items.some((i, k) => itemErr(i, k)) ? "Fix the watches above." : null,
    pm: !pm ? "Pick a payment mode." : null,
  };
  const ok = Object.values(errs).every((e) => !e);

  const matches = useMemo(() => {
    const s = pick.trim().toLowerCase();
    if (!s) return [];
    return db.products
      .filter((p) => totalStock(p) > 0 && `${p.name} ${p.code}`.toLowerCase().includes(s))
      .slice(0, 6);
  }, [db.products, pick]);

  const save = () => {
    setTried(true);
    if (!ok) return;
    const by = me ? byLine(me) : "";
    let no = 0;
    writeDB((d) => {
      d.counters.sale += 1;
      no = d.counters.sale;
      const now = Date.now();
      const id = uid();
      d.sales.unshift({ id, no, at: now, customerName: name.trim(), mobile: digits10(mobile), customerType: type, items, paymentModeId: pm, note: note.trim(), by });
      for (const i of items) {
        const p = d.products.find((x) => x.id === i.productId)!;
        p.stock[i.warehouseId] = (p.stock[i.warehouseId] ?? 0) - i.qty;
        d.moves.unshift({ id: uid(), at: now, productId: p.id, warehouseId: i.warehouseId, qty: -i.qty, reason: "sale", by, note: `Sale #${no}` });
      }
    });
    toast(`Sale #${no} saved`);
    onClose();
  };

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title="Record sale"
      footer={
        <>
          <span className="mr-auto self-center text-lg font-extrabold">Total {formatPrice(lineTotal(items))}</span>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save}>Save sale</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" error={tried ? errs.name : null}>
            <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="Person or shop name" autoFocus />
          </Field>
          <Field label="Mobile (optional)" error={tried ? errs.mobile : null}>
            <Input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/[^\d]/g, "").slice(0, 10))} inputMode="numeric" placeholder="10-digit number" />
          </Field>
        </div>
        <Field label="Customer type" hint="Sets the rate for each watch. You can still change the rate.">
          <Segments
            value={type}
            onChange={changeType}
            options={[
              { value: "wholesale", label: "Wholesaler" },
              { value: "reseller", label: "Reseller" },
              { value: "regular", label: "Normal" },
            ]}
          />
        </Field>

        <section>
          <p className="text-sm font-bold">Watches</p>
          <div className="mt-2 flex flex-col gap-3">
            {items.map((i, k) => {
              const p = product(i.productId);
              const e = tried || i.qty > 0 ? itemErr(i, k) : null;
              return (
                <div key={k} className="rounded-2xl border border-line p-3">
                  <div className="flex items-center gap-3">
                    <Thumb src={p.photos[0]} className="size-12" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{p.name}</span>
                      <span className="block text-xs font-semibold text-slate">{p.code}</span>
                    </span>
                    <Button variant="ghost" size="sm" aria-label="Remove watch" onClick={() => setItems(items.filter((_, j) => j !== k))}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
                    <Field label="From warehouse">
                      <Select value={i.warehouseId} onChange={(ev) => set(k, { warehouseId: ev.target.value })}>
                        {db.warehouses.map((w) => (
                          <option key={w.id} value={w.id}>{w.name} ({p.stock[w.id] ?? 0})</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Quantity">
                      <QtyInput value={String(i.qty)} onChange={(v) => set(k, { qty: Number(v) || 0 })} />
                    </Field>
                    <Field label="Rate (₹)">
                      <Input value={String(i.rate || "")} onChange={(ev) => set(k, { rate: Number(ev.target.value.replace(/[^\d]/g, "").slice(0, 8)) || 0 })} inputMode="numeric" />
                    </Field>
                  </div>
                  {e && <p className="mt-2 text-sm font-semibold text-[#b3261e]">{e}</p>}
                </div>
              );
            })}
            <div className="relative">
              <SearchBox value={pick} onChange={setPick} placeholder="Add a watch: type name or code" />
              {matches.length > 0 && (
                <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => add(p.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-paper">
                        <Thumb src={p.photos[0]} className="size-10" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{p.name}</span>
                          <span className="block text-xs font-semibold text-slate">
                            {p.code} · {totalStock(p)} in stock
                          </span>
                        </span>
                        <span className="text-sm font-bold">{formatPrice(p.prices[type])}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {pick.trim() && matches.length === 0 && <p className="mt-2 text-sm font-semibold text-slate">No watch with stock matches “{pick}”.</p>}
            </div>
            {tried && errs.items && <p className="text-sm font-semibold text-[#b3261e]">{errs.items}</p>}
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid by" error={tried ? errs.pm : null}>
            <Select value={pm} onChange={(e) => setPm(e.target.value)}>
              <option value="">Pick a payment mode</option>
              {db.paymentModes.filter((m) => m.active).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Note (optional)">
            <Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder="e.g. Bill no. or UPI reference" />
          </Field>
        </div>
      </div>
    </Modal>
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
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Goods returns"
        description="When a customer brings watches back. Stock goes back up by itself."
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
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold">Return #R{r.no}</span>
                      <Badge>Sale #{sale?.no ?? "?"}</Badge>
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold text-slate">
                      {sale?.customerName} · {r.items.map((i) => `${db.products.find((p) => p.id === i.productId)?.name ?? "Deleted"} × ${i.qty}`).join(", ")}
                    </span>
                    <span className="block text-xs font-semibold text-slate">
                      {fmtDateTime(r.at)} · {r.reason || "No reason"} · refund by {nameOf(db.paymentModes, r.refundModeId)}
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
  const [pm, setPm] = useState(db.paymentModes.find((m) => m.active)?.id ?? "");
  const sale = db.sales.find((s) => s.id === sid);
  const already = sale ? returnedFor(db, sale.id) : {};
  const keyOf = (i: LineItem) => `${i.productId}|${i.warehouseId}`;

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
  const err = !sale ? "Pick the sale." : lines.length === 0 ? "Pick at least one watch that came back." : !pm ? "Pick how you refunded." : null;

  const save = () => {
    if (err || !sale) return;
    const by = me ? byLine(me) : "";
    let no = 0;
    writeDB((d) => {
      d.counters.ret += 1;
      no = d.counters.ret;
      const now = Date.now();
      d.returns.unshift({ id: uid(), no, at: now, saleId: sale.id, items: lines, reason: reason.trim(), refundModeId: pm, by });
      for (const i of lines) {
        const p = d.products.find((x) => x.id === i.productId);
        if (!p) continue;
        p.stock[i.warehouseId] = (p.stock[i.warehouseId] ?? 0) + i.qty;
        d.moves.unshift({ id: uid(), at: now, productId: p.id, warehouseId: i.warehouseId, qty: i.qty, reason: "return", by, note: `Return #R${no}` });
      }
    });
    toast(`Return #R${no} saved. Stock added back.`);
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
          <span className="mr-auto self-center text-lg font-extrabold">Refund {formatPrice(lineTotal(lines))}</span>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!err}>Save return</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {!sale ? (
          <section>
            <p className="text-sm font-bold">Which sale?</p>
            <SearchBox value={find} onChange={setFind} placeholder="Sale no., customer name or mobile" className="mt-2" />
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {matches.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setSid(s.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-paper">
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">#{s.no} · {s.customerName}</span>
                      <span className="block text-xs font-semibold text-slate">{fmtDateTime(s.at)}</span>
                    </span>
                    <span className="text-sm font-extrabold">{formatPrice(lineTotal(s.items))}</span>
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
                      <Thumb src={p?.photos[0]} className="size-12" />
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
                          <QtyInput value={String(qty[k] ?? 0)} onChange={(v) => setQty({ ...qty, [k]: Math.min(max, Math.max(0, Number(v) || 0)) })} />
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Refunded by">
                <Select value={pm} onChange={(e) => setPm(e.target.value)}>
                  <option value="">Pick a payment mode</option>
                  {db.paymentModes.filter((m) => m.active).map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Reason (optional)">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 120))} className="min-h-12" placeholder="e.g. Not working, wrong model" />
              </Field>
            </div>
          </>
        )}
        {sale && err && lines.length === 0 && <p className="text-sm font-semibold text-slate">{err}</p>}
      </div>
    </Modal>
  );
}
