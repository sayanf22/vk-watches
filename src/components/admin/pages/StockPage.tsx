"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ArrowRightLeft, ClipboardCheck, Minus, Plus } from "lucide-react";
import { byLine, useAdminSession } from "@/lib/admin/auth";
import { fmtDateTime, nameOf, totalStock, uid, useDB, writeDB, type Product, type StockMove } from "@/lib/admin/db";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Empty,
  Field,
  Modal,
  PageHeader,
  QtyInput,
  SearchBox,
  Segments,
  Select,
  Thumb,
  Textarea,
  toast,
} from "../ui";

type Show = "all" | "low" | "out";
type Action = "add" | "remove" | "move" | "set";

const REASON: Record<StockMove["reason"], string> = {
  added: "Added",
  removed: "Removed",
  sale: "Sale",
  return: "Return",
  "moved-in": "Moved in",
  "moved-out": "Moved out",
  adjusted: "Count corrected",
};

const REMOVE_REASONS = ["Damaged", "Lost or missing", "Sent for repair", "Given as sample", "Counting mistake", "Other"];

const ACTIONS: { value: Action; label: string; hint: string }[] = [
  { value: "add", label: "Add", hint: "New units arrived" },
  { value: "remove", label: "Remove", hint: "Damaged, lost, repair" },
  { value: "move", label: "Move", hint: "Between warehouses" },
  { value: "set", label: "Set count", hint: "After counting" },
];

export function StockPage() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [target, setTarget] = useState<{ id: string; action: Action } | null>(null);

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
  const units = db.products.reduce((a, p) => a + totalStock(p), 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Stock"
        description="Units in each warehouse. Add, remove, move or set the exact count. Sales lower stock and returns add it back by themselves."
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Search name or code" className="sm:max-w-sm sm:flex-1" />
        <Segments
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All", count: db.products.length },
            { value: "low", label: "Low", count: counts.low },
            { value: "out", label: "Sold out", count: counts.out },
          ]}
        />
        <p className="text-sm font-semibold text-slate sm:ml-auto">{units} units in all warehouses</p>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="Nothing here" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((p) => {
              const t = totalStock(p);
              return (
                <li key={p.id} className="grid gap-3 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(14rem,1fr)_auto_auto] xl:items-center xl:gap-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <Thumb src={p.photos[0]} className="size-12" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="block text-xs font-semibold text-slate">{p.code}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {db.warehouses.map((w) => {
                      const n = p.stock[w.id] ?? 0;
                      return (
                        <span key={w.id} className={`flex min-w-[6.5rem] flex-col rounded-xl px-3 py-1.5 ${n ? "bg-paper" : "bg-paper/50"}`}>
                          <span className="truncate text-[0.68rem] font-bold uppercase tracking-[0.08em] text-slate">{w.name}</span>
                          <span className={`text-lg font-extrabold leading-tight ${n ? "text-ink" : "text-mist"}`}>{n}</span>
                        </span>
                      );
                    })}
                    <span className="ml-1">
                      {t === 0 ? <Badge tone="dark">Sold out</Badge> : <Badge tone={t <= 2 ? "warn" : "ok"}>{t} total</Badge>}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 xl:justify-end">
                    <Button size="sm" onClick={() => setTarget({ id: p.id, action: "add" })}>
                      <Plus className="size-4" aria-hidden /> Add
                    </Button>
                    <Button size="sm" variant="secondary" disabled={t === 0} onClick={() => setTarget({ id: p.id, action: "remove" })}>
                      <Minus className="size-4" aria-hidden /> Remove
                    </Button>
                    <Button size="sm" variant="secondary" disabled={t === 0 || db.warehouses.length < 2} onClick={() => setTarget({ id: p.id, action: "move" })}>
                      <ArrowRightLeft className="size-4" aria-hidden /> Move
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setTarget({ id: p.id, action: "set" })}>
                      <ClipboardCheck className="size-4" aria-hidden /> Set count
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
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
              .slice(0, 12)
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

      {target && (
        <ChangeStock
          key={`${target.id}-${target.action}`}
          productId={target.id}
          initial={target.action}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function ChangeStock({ productId, initial, onClose }: { productId: string; initial: Action; onClose: () => void }) {
  const db = useDB()!;
  const me = useAdminSession();
  const p = db.products.find((x) => x.id === productId) as Product;
  const firstWithStock = db.warehouses.find((w) => (p.stock[w.id] ?? 0) > 0)?.id ?? db.warehouses[0]?.id ?? "";
  const [action, setAction] = useState<Action>(initial);
  const [wh, setWh] = useState(initial === "add" || initial === "set" ? (db.warehouses[0]?.id ?? "") : firstWithStock);
  const [toPick, setTo] = useState("");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(db.warehouses.map((w) => [w.id, String(p.stock[w.id] ?? 0)])),
  );
  const [step, setStep] = useState<"edit" | "confirm">("edit");

  const to = toPick && toPick !== wh ? toPick : (db.warehouses.find((w) => w.id !== wh)?.id ?? "");
  const n = Number(qty) || 0;
  const have = p.stock[wh] ?? 0;
  const after: Record<string, number> = { ...p.stock };
  if (action === "add") after[wh] = have + n;
  if (action === "remove") after[wh] = have - n;
  if (action === "move") {
    after[wh] = have - n;
    after[to] = (p.stock[to] ?? 0) + n;
  }
  if (action === "set") for (const w of db.warehouses) after[w.id] = Number(counts[w.id]) || 0;
  const changed = db.warehouses.filter((w) => (after[w.id] ?? 0) !== (p.stock[w.id] ?? 0));

  const err =
    action === "set"
      ? changed.length === 0
        ? "Change at least one count."
        : null
      : n <= 0
        ? "Enter how many units."
        : action !== "add" && n > have
          ? `Only ${have} in ${nameOf(db.warehouses, wh)}.`
          : action === "move" && to === wh
            ? "Pick a different warehouse."
            : action === "remove" && !reason
              ? "Pick a reason."
              : null;

  const save = () => {
    const by = me ? byLine(me) : "";
    const text = [action === "remove" ? reason : null, note.trim() || null].filter(Boolean).join(" · ") || undefined;
    writeDB((d) => {
      const x = d.products.find((y) => y.id === p.id)!;
      const now = Date.now();
      const log = (w: string, q: number, r: StockMove["reason"]) =>
        d.moves.unshift({ id: uid(), at: now, productId: x.id, warehouseId: w, qty: q, reason: r, by, note: text });
      if (action === "add") log(wh, n, "added");
      if (action === "remove") log(wh, -n, "removed");
      if (action === "move") {
        log(wh, -n, "moved-out");
        log(to, n, "moved-in");
      }
      if (action === "set") for (const w of changed) log(w.id, (after[w.id] ?? 0) - (x.stock[w.id] ?? 0), "adjusted");
      for (const w of d.warehouses) x.stock[w.id] = Math.max(0, after[w.id] ?? 0);
    });
    const total = Object.values(after).reduce((a, b) => a + b, 0);
    toast(total === 0 ? `${p.name} is now sold out` : `${p.name}: stock saved (${total} total)`);
    onClose();
  };

  const verb = { add: "Add stock", remove: "Remove stock", move: "Move stock", set: "Save counts" }[action];

  return (
    <Modal
      open
      onClose={onClose}
      title={p.name}
      footer={
        step === "edit" ? (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={() => setStep("confirm")} disabled={!!err}>
              Review <ArrowRight className="size-4" aria-hidden />
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep("edit")}>Back</Button>
            <Button variant={action === "remove" ? "dangerSolid" : "primary"} onClick={save} autoFocus>
              Yes, {verb.toLowerCase()}
            </Button>
          </>
        )
      }
    >
      {step === "edit" ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="What do you want to do?">
            {ACTIONS.map((a) => {
              const off = (a.value === "remove" || a.value === "move") && totalStock(p) === 0;
              return (
                <button
                  key={a.value}
                  type="button"
                  role="radio"
                  aria-checked={action === a.value}
                  disabled={off}
                  onClick={() => {
                    setAction(a.value);
                    if (a.value === "remove" || a.value === "move") setWh(firstWithStock);
                  }}
                  className={`rounded-2xl border px-3 py-2.5 text-left transition-colors disabled:opacity-40 ${
                    action === a.value ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-slate/50"
                  }`}
                >
                  <span className="block text-sm font-extrabold">{a.label}</span>
                  <span className={`block text-xs font-semibold ${action === a.value ? "text-mist" : "text-slate"}`}>{a.hint}</span>
                </button>
              );
            })}
          </div>

          {action === "set" ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-slate">Type how many you counted in each warehouse.</p>
              {db.warehouses.map((w) => (
                <div key={w.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{w.name}</span>
                    <span className="block text-xs font-semibold text-slate">Now {p.stock[w.id] ?? 0}</span>
                  </span>
                  <div className="w-44">
                    <QtyInput
                      min={0}
                      label={`${w.name} count`}
                      value={counts[w.id] ?? "0"}
                      onChange={(v) => setCounts({ ...counts, [w.id]: v })}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={action === "move" ? "From" : "Warehouse"}>
                  <Select value={wh} onChange={(e) => setWh(e.target.value)}>
                    {db.warehouses.map((w) => (
                      <option key={w.id} value={w.id} disabled={action !== "add" && (p.stock[w.id] ?? 0) === 0}>
                        {w.name} ({p.stock[w.id] ?? 0})
                      </option>
                    ))}
                  </Select>
                </Field>
                {action === "move" ? (
                  <Field label="To">
                    <Select value={to} onChange={(e) => setTo(e.target.value)}>
                      {db.warehouses.filter((w) => w.id !== wh).map((w) => (
                        <option key={w.id} value={w.id}>{w.name} ({p.stock[w.id] ?? 0})</option>
                      ))}
                    </Select>
                  </Field>
                ) : (
                  <Field label="Units">
                    <QtyInput value={qty} onChange={setQty} max={action === "remove" ? Math.max(1, have) : 99999} />
                  </Field>
                )}
              </div>
              {action === "move" && (
                <Field label="Units">
                  <QtyInput value={qty} onChange={setQty} max={Math.max(1, have)} />
                </Field>
              )}
              {action === "remove" && (
                <Field label="Why are you removing it?">
                  <div className="flex flex-wrap gap-2">
                    {REMOVE_REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={reason === r}
                        onClick={() => setReason(r)}
                        className={`rounded-full border px-3.5 py-2 text-sm font-bold transition-colors ${
                          reason === r ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-slate/50"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
            </>
          )}

          <Field label="Note (optional)">
            <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} className="min-h-16" placeholder="Anything the team should know" />
          </Field>
          {err && <p className="text-sm font-semibold text-[#b3261e]">{err}</p>}
          {action === "remove" && (
            <p className="rounded-2xl bg-paper px-4 py-3 text-xs font-semibold text-slate">
              Selling a watch? Record it in Sales instead, so the sale is saved and stock goes down by itself.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-base font-semibold">Please check before saving:</p>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {changed.map((w) => {
              const from = p.stock[w.id] ?? 0;
              const toN = after[w.id] ?? 0;
              return (
                <li key={w.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-bold">{w.name}</span>
                  <span className="flex items-center gap-2 text-lg font-extrabold">
                    <span className="text-slate">{from}</span>
                    <ArrowRight className="size-4 text-slate" aria-hidden />
                    <span className={toN < from ? "text-[#b3261e]" : "text-[#14532d]"}>{toN}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          {action === "remove" && reason && <p className="text-sm font-semibold text-slate">Reason: {reason}{note.trim() ? ` · ${note.trim()}` : ""}</p>}
          {Object.values(after).reduce((a, b) => a + b, 0) === 0 && (
            <p className="rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-paper">After this, customers will see this watch as Sold out.</p>
          )}
        </div>
      )}
    </Modal>
  );
}

