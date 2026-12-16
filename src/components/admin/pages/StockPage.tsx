"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft, PackageMinus, PackagePlus } from "lucide-react";
import { byLine, useAdminSession } from "@/lib/admin/auth";
import { fmtDateTime, nameOf, totalStock, uid, useDB, writeDB, type Product, type StockMove } from "@/lib/admin/db";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchBox,
  Segments,
  Select,
  TableWrap,
  tdCls,
  thCls,
  Thumb,
  Textarea,
  toast,
} from "../ui";

type Show = "all" | "low" | "out";
type Action = "add" | "remove" | "move";

const REASON: Record<StockMove["reason"], string> = {
  added: "Added",
  removed: "Removed",
  sale: "Sale",
  return: "Return",
  "moved-in": "Moved in",
  "moved-out": "Moved out",
};

export function StockPage() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [target, setTarget] = useState<{ p: Product; action: Action } | null>(null);

  const rows = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    return db.products
      .filter((p) => !s || `${p.name} ${p.code}`.toLowerCase().includes(s))
      .filter((p) => (show === "all" ? true : show === "out" ? totalStock(p) === 0 : totalStock(p) > 0 && totalStock(p) <= 2))
      .sort((a, b) => totalStock(a) - totalStock(b));
  }, [db, q, show]);

  if (!db) return null;
  const counts = {
    low: db.products.filter((p) => totalStock(p) > 0 && totalStock(p) <= 2).length,
    out: db.products.filter((p) => totalStock(p) === 0).length,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Stock"
        description="Units in each warehouse. Sales lower stock and returns add it back by themselves. At 0 the watch shows Sold out."
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Search name or code" className="sm:max-w-sm sm:flex-1" />
        <Segments
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            { value: "low", label: "Low", count: counts.low },
            { value: "out", label: "Sold out", count: counts.out },
          ]}
        />
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="Nothing here" />
        ) : (
          <TableWrap>
            <table className="w-full min-w-[46rem]">
              <thead className="border-b border-line bg-paper/60">
                <tr>
                  <th className={thCls}>Product</th>
                  {db.warehouses.map((w) => (
                    <th key={w.id} className={`${thCls} text-center`}>{w.name}</th>
                  ))}
                  <th className={`${thCls} text-center`}>Total</th>
                  <th className={thCls}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => {
                  const t = totalStock(p);
                  return (
                    <tr key={p.id}>
                      <td className={tdCls}>
                        <span className="flex items-center gap-3">
                          <Thumb src={p.photos[0]} className="size-11" />
                          <span className="min-w-0">
                            <span className="block font-bold">{p.name}</span>
                            <span className="block text-xs font-semibold text-slate">{p.code}</span>
                          </span>
                        </span>
                      </td>
                      {db.warehouses.map((w) => (
                        <td key={w.id} className={`${tdCls} text-center text-base font-bold ${(p.stock[w.id] ?? 0) === 0 ? "text-mist" : ""}`}>
                          {p.stock[w.id] ?? 0}
                        </td>
                      ))}
                      <td className={`${tdCls} text-center`}>
                        {t === 0 ? <Badge tone="dark">Sold out</Badge> : <Badge tone={t <= 2 ? "warn" : "ok"}>{t}</Badge>}
                      </td>
                      <td className={tdCls}>
                        <span className="flex justify-end gap-1.5">
                          <Button size="sm" onClick={() => setTarget({ p, action: "add" })}>
                            <PackagePlus className="size-4" aria-hidden /> Add
                          </Button>
                          <Button size="sm" variant="secondary" aria-label="Remove or move" onClick={() => setTarget({ p, action: t > 0 ? "move" : "add" })}>
                            <ArrowRightLeft className="size-4" aria-hidden />
                          </Button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Card>
        <CardHeader title="Recent stock changes" />
        {db.moves.length === 0 ? (
          <Empty title="No changes yet" />
        ) : (
          <ul className="divide-y divide-line">
            {[...db.moves]
              .sort((a, b) => b.at - a.at)
              .slice(0, 10)
              .map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{db.products.find((p) => p.id === m.productId)?.name ?? "Deleted product"}</span>
                    <span className="block text-xs font-semibold text-slate">
                      {REASON[m.reason]} · {nameOf(db.warehouses, m.warehouseId)} · {m.by} · {fmtDateTime(m.at)}
                      {m.note ? ` · ${m.note}` : ""}
                    </span>
                  </span>
                  <Badge tone={m.qty > 0 ? "ok" : "bad"}>
                    {m.qty > 0 ? "+" : ""}
                    {m.qty}
                  </Badge>
                </li>
              ))}
          </ul>
        )}
      </Card>

      {target && <ChangeStock product={target.p} initial={target.action} onClose={() => setTarget(null)} />}
    </div>
  );
}

function ChangeStock({ product, initial, onClose }: { product: Product; initial: Action; onClose: () => void }) {
  const db = useDB()!;
  const me = useAdminSession();
  const p = db.products.find((x) => x.id === product.id) ?? product;
  const [action, setAction] = useState<Action>(initial);
  const [wh, setWh] = useState(() => (initial === "add" ? db.warehouses[0]?.id : db.warehouses.find((w) => (p.stock[w.id] ?? 0) > 0)?.id) ?? "");
  const [to, setTo] = useState(() => db.warehouses.find((w) => w.id !== wh)?.id ?? "");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const n = Number(qty) || 0;
  const have = p.stock[wh] ?? 0;
  const err =
    n <= 0 ? "Enter how many units." : action !== "add" && n > have ? `Only ${have} in ${nameOf(db.warehouses, wh)}.` : action === "move" && to === wh ? "Pick a different warehouse." : null;

  const save = () => {
    if (err) return;
    const by = me ? byLine(me) : "";
    writeDB((d) => {
      const x = d.products.find((y) => y.id === p.id)!;
      const now = Date.now();
      const log = (w: string, q: number, reason: StockMove["reason"]) =>
        d.moves.unshift({ id: uid(), at: now, productId: x.id, warehouseId: w, qty: q, reason, by, note: note.trim() || undefined });
      if (action === "add") {
        x.stock[wh] = (x.stock[wh] ?? 0) + n;
        log(wh, n, "added");
      } else if (action === "remove") {
        x.stock[wh] = (x.stock[wh] ?? 0) - n;
        log(wh, -n, "removed");
      } else {
        x.stock[wh] = (x.stock[wh] ?? 0) - n;
        x.stock[to] = (x.stock[to] ?? 0) + n;
        log(wh, -n, "moved-out");
        log(to, n, "moved-in");
      }
    });
    toast(action === "add" ? `${n} added` : action === "remove" ? `${n} removed` : `${n} moved`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={p.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!err}>
            {action === "add" ? "Add stock" : action === "remove" ? "Remove stock" : "Move stock"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Segments
          value={action}
          onChange={setAction}
          options={[
            { value: "add", label: "Add" },
            { value: "remove", label: "Remove" },
            { value: "move", label: "Move" },
          ]}
        />
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-paper p-3 text-center">
          {db.warehouses.map((w) => (
            <div key={w.id}>
              <p className="truncate text-xs font-bold text-slate">{w.name}</p>
              <p className="text-xl font-extrabold">{p.stock[w.id] ?? 0}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={action === "move" ? "From" : "Warehouse"}>
            <Select value={wh} onChange={(e) => setWh(e.target.value)}>
              {db.warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({p.stock[w.id] ?? 0})</option>
              ))}
            </Select>
          </Field>
          {action === "move" ? (
            <Field label="To">
              <Select value={to} onChange={(e) => setTo(e.target.value)}>
                {db.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Units">
              <QtyInput value={qty} onChange={setQty} />
            </Field>
          )}
        </div>
        {action === "move" && (
          <Field label="Units">
            <QtyInput value={qty} onChange={setQty} />
          </Field>
        )}
        <Field label="Note (optional)" hint={action === "remove" ? "e.g. damaged, sent for repair" : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} className="min-h-16" />
        </Field>
        {err && n > 0 && <p className="text-sm font-semibold text-[#b3261e]">{err}</p>}
        {action === "remove" && <p className="flex items-center gap-2 text-xs font-semibold text-slate"><PackageMinus className="size-4" aria-hidden /> For sales use the Accounts panel, so the sale is recorded.</p>}
      </div>
    </Modal>
  );
}

function QtyInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const n = Number(value) || 0;
  return (
    <div className="flex gap-2">
      <Button variant="secondary" aria-label="One less" className="h-12 w-12 px-0 text-lg" onClick={() => onChange(String(Math.max(1, n - 1)))}>
        −
      </Button>
      <Input value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 5))} inputMode="numeric" className="text-center text-lg font-bold" />
      <Button variant="secondary" aria-label="One more" className="h-12 w-12 px-0 text-lg" onClick={() => onChange(String(n + 1))}>
        +
      </Button>
    </div>
  );
}

export { QtyInput };
