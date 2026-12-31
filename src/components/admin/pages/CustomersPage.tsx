"use client";

import { useMemo, useState } from "react";
import { Building2, CalendarClock, Pencil, Phone, Plus, Repeat2, ShoppingBag, Trash2, UserRound } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { customerStats, type CustomerStats } from "@/lib/admin/customers";
import { bounds, saleNet } from "@/lib/admin/money";
import { act } from "@/lib/admin/api";
import { fmtAgo, fmtDate, fmtDateTime, isLive, nameOf, useDB, type Customer } from "@/lib/admin/db";
import { formatPrice } from "@/lib/catalogue";
import { formatPhone, telHref } from "@/lib/settings";
import type { CustomerType } from "@/lib/types";
import { BarChart, compactMoney } from "../charts";
import { Badge, Button, Card, CardHeader, ConfirmDialog, Empty, Modal, PageHeader, SearchBox, Segments, Select, Stat, Thumb, toast, useNow } from "../ui";
import { CustomerForm, TypeBadge } from "./customerParts";
import { PaymentBadge, SaleForm, type SaleSeed } from "./SalesPages";

type Sort = "spent" | "recent" | "name" | "new";

export function CustomersPage() {
  const db = useDB();
  const me = useAdminSession();
  const now = useNow(30_000);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | CustomerType>("all");
  const [sort, setSort] = useState<Sort>("spent");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const id = new URLSearchParams(window.location.search).get("c");
    if (id) history.replaceState(history.state, "", window.location.pathname);
    return id;
  });
  const [sale, setSale] = useState<SaleSeed | null>(null);

  const rows = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, "");
    return db.customers
      .filter((c) => type === "all" || c.type === type)
      .filter((c) => !s || `${c.name} ${c.businessName}`.toLowerCase().includes(s) || (digits.length >= 3 && c.mobile.includes(digits)))
      .map((c) => ({ c, st: customerStats(db, c.id) }))
      .sort((a, b) =>
        sort === "spent" ? b.st.spent - a.st.spent
        : sort === "recent" ? (b.st.lastAt ?? 0) - (a.st.lastAt ?? 0)
        : sort === "new" ? b.c.createdAt - a.c.createdAt
        : a.c.name.localeCompare(b.c.name),
      );
  }, [db, q, type, sort]);
  // Every customer's unpaid amount: the same total as adding up customerStats(c).outstanding,
  // without building each one's history.
  const owed = useMemo(() => {
    if (!db) return 0;
    const ids = new Set(db.customers.map((c) => c.id));
    return db.sales.reduce((a, s) => (s.paymentStatus === "unpaid" && s.customerId && ids.has(s.customerId) ? a + saleNet(db, s) : a), 0);
  }, [db]);

  if (!db) return null;
  const isSuper = me?.role === "super";
  const online = new Set(db.sessions.filter((s) => s.kind === "customer" && isLive(s, now) && s.customerId).map((s) => s.customerId));
  const month = bounds("month", now);
  const open = db.customers.find((c) => c.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Customers"
        description="Everyone who entered a code or was added by you. One mobile number is one customer, so repeat visits reuse the same profile."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden /> Add customer
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label="Customers" value={db.customers.length} hint={`${db.customers.filter((c) => c.kind === "business").length} business`} tone="dark" />
        <Stat label="Online now" value={online.size} />
        <Stat label="New this month" value={db.customers.filter((c) => c.createdAt >= month.start).length} />
        <Stat label="Not paid" value={formatPrice(owed)} tone={owed ? "accent" : "plain"} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, business or mobile" className="sm:max-w-sm sm:flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <Segments
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "All" },
              { value: "wholesale", label: "Wholesale" },
              { value: "reseller", label: "Reseller" },
              { value: "regular", label: "Normal" },
            ]}
          />
          <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort" className="w-44 [&_select]:h-10 [&_select]:rounded-full [&_select]:text-sm [&_select]:font-bold">
            <option value="spent">Top spenders</option>
            <option value="recent">Latest order</option>
            <option value="new">Newest customer</option>
            <option value="name">Name A–Z</option>
          </Select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No customers found">Customers appear here when they enter a code, or when you add them.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(({ c, st }) => (
              <li key={c.id}>
                <button type="button" onClick={() => setOpenId(c.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-paper/60 sm:px-5">
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-paper text-ink">
                    {c.kind === "business" ? <Building2 className="size-5" aria-hidden /> : <UserRound className="size-5" aria-hidden />}
                    {online.has(c.id) && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-[#2f9d64]" aria-label="Online" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold">{c.name}</span>
                      <TypeBadge type={c.type} />
                    </span>
                    <span className="block truncate text-xs font-semibold text-slate">
                      {formatPhone(c.mobile)} · {st.orderCount} {st.orderCount === 1 ? "order" : "orders"}
                      {st.lastAt ? ` · last ${fmtAgo(st.lastAt, now)}` : " · no orders yet"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-extrabold">{formatPrice(st.spent)}</span>
                    {st.outstanding > 0 && <Badge tone="warn">{formatPrice(st.outstanding)} due</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {adding && <CustomerForm customer={null} onClose={() => setAdding(false)} onSaved={(id) => setOpenId(id)} />}
      {open && !sale && (
        <CustomerDetail
          key={open.id}
          customer={open}
          canManage={isSuper}
          onClose={() => setOpenId(null)}
          onSale={(seed) => setSale(seed)}
        />
      )}
      {sale && <SaleForm initial={sale} onClose={() => setSale(null)} />}
    </div>
  );
}

function CustomerDetail({
  customer,
  canManage,
  onClose,
  onSale,
}: {
  customer: Customer;
  canManage: boolean;
  onClose: () => void;
  onSale: (seed: SaleSeed) => void;
}) {
  const db = useDB()!;
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState(false);
  const st: CustomerStats = customerStats(db, customer.id);
  const monthsOrdered = st.months.filter((m) => m.orders > 0).length;
  const seedFrom = (items: { productId: string; qty: number }[]): SaleSeed => {
    const merged = new Map<string, number>();
    for (const i of items) merged.set(i.productId, (merged.get(i.productId) ?? 0) + i.qty);
    return { customerId: customer.id, items: [...merged].map(([productId, qty]) => ({ productId, qty })) };
  };

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={customer.name}
      footer={
        <>
          {canManage && (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden /> Edit
              </Button>
              {st.orderCount === 0 && (
                <Button variant="danger" onClick={() => setDel(true)}>
                  <Trash2 className="size-4" aria-hidden /> Delete
                </Button>
              )}
            </>
          )}
          <Button onClick={() => onSale({ customerId: customer.id })} className="sm:ml-auto">
            <ShoppingBag className="size-4" aria-hidden /> New sale
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="rounded-2xl bg-paper/70 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeBadge type={customer.type} />
            <Badge tone={customer.kind === "business" ? "accent" : "plain"}>{customer.kind === "business" ? "Business (B2B)" : "Individual"}</Badge>
            <Badge>{customer.source === "access" ? "Joined with a code" : "Added by admin"}</Badge>
          </div>
          {customer.businessName && customer.businessName !== customer.name && <p className="mt-2 text-sm font-bold">{customer.businessName}</p>}
          <a href={telHref(customer.mobile)} className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold text-ink underline-offset-4 hover:underline">
            <Phone className="size-4" aria-hidden /> {formatPhone(customer.mobile)}
          </a>
          <p className="mt-1 text-xs font-semibold text-slate">
            Customer since {fmtDate(customer.createdAt)}
            {customer.lastSeenAt ? ` · last in the catalogue ${fmtAgo(customer.lastSeenAt)}` : ""} · {customer.visits} {customer.visits === 1 ? "visit" : "visits"}
          </p>
          {customer.notes && <p className="mt-2 rounded-xl bg-white px-3 py-2 text-sm">{customer.notes}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Total spent" value={formatPrice(st.spent)} tone="dark" hint="after returns" />
          <Stat label="Orders" value={st.orderCount} hint={st.avgOrder ? `${formatPrice(st.avgOrder)} on average` : undefined} />
          <Stat label="Not paid" value={formatPrice(st.outstanding)} tone={st.outstanding ? "accent" : "plain"} />
          <Stat label="Orders / month" value={st.ordersPerMonth || "0"} hint={`ordered in ${monthsOrdered} of 12 months`} />
          <Stat label="Between orders" value={st.avgGapDays !== null ? `${st.avgGapDays} days` : "-"} hint="on average" />
          <Stat label="Last order" value={st.lastAt ? fmtAgo(st.lastAt) : "-"} hint={st.firstAt ? `first ${fmtDate(st.firstAt)}` : undefined} />
        </div>

        <Card className="p-3.5 sm:p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-extrabold">
            <CalendarClock className="size-4" aria-hidden /> Monthly purchases, last 12 months
          </p>
          <BarChart
            data={st.months.map((m) => ({ label: m.label, a: m.spend, hint: `${m.label}: ${formatPrice(m.spend)} in ${m.orders} ${m.orders === 1 ? "order" : "orders"}` }))}
            height={120}
            legend={["Spend"]}
          />
          <p className="mt-2 text-xs font-semibold text-slate">Busiest month: {busiest(st)}</p>
        </Card>

        {st.topProducts.length > 0 && (
          <Card>
            <CardHeader title="What they buy" action={st.repeatProducts ? <Badge tone="accent">{st.repeatProducts} bought again</Badge> : undefined} />
            <ul className="divide-y divide-line">
              {st.topProducts.slice(0, 5).map((t) => {
                const p = db.products.find((x) => x.id === t.productId);
                return (
                  <li key={t.productId} className="flex items-center gap-3 px-4 py-2.5">
                    <Thumb src={p?.photos[0]} className="size-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{p?.name ?? "Deleted product"}</span>
                      <span className="block text-xs font-semibold text-slate">
                        {t.qty} bought in {t.orders} {t.orders === 1 ? "order" : "orders"}
                      </span>
                    </span>
                    {t.orders >= 2 && <Badge tone="ok">Repeat</Badge>}
                    <span className="text-sm font-extrabold">{formatPrice(t.amount)}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        <Card>
          <CardHeader title={`Purchase history (${st.orderCount})`} />
          {st.orders.length === 0 ? (
            <Empty title="No purchases yet">Record a sale to start their history.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {st.orders.map((s) => (
                <li key={s.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">
                      #{s.no} <span className="font-semibold text-slate">· {fmtDateTime(s.at)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <PaymentBadge s={s} />
                      <span className="text-sm font-extrabold">{formatPrice(s.items.reduce((a, i) => a + i.qty * i.rate, 0))}</span>
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-0.5 text-xs font-semibold text-slate">
                    {s.items.map((i, k) => (
                      <li key={k}>
                        {db.products.find((p) => p.id === i.productId)?.name ?? "Deleted product"} × {i.qty} at {formatPrice(i.rate)}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate">
                      {s.paymentModeId ? `Paid by ${nameOf(db.paymentModes, s.paymentModeId)}` : "Not paid yet"}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => onSale(seedFrom(s.items))}>
                      <Repeat2 className="size-4" aria-hidden /> Repeat order
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {editing && <CustomerForm customer={customer} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={del}
        title={`Delete ${customer.name}?`}
        confirmLabel="Yes, delete"
        tone="danger"
        onClose={() => setDel(false)}
        onConfirm={async () => {
          try {
            await act("customer.delete", { id: customer.id });
          } catch (e) {
            toast(e instanceof Error ? e.message : "Something went wrong. Please try again.", "bad");
            return false;
          }
          toast("Customer deleted");
          onClose();
        }}
      >
        <p className="text-sm text-slate">They have no purchases, so nothing else changes. They can enter a code and create a profile again.</p>
      </ConfirmDialog>
    </Modal>
  );
}

function busiest(st: CustomerStats) {
  const best = [...st.months].sort((a, b) => b.spend - a.spend)[0];
  return best && best.spend > 0 ? `${best.label}, ${compactMoney(best.spend)}` : "no purchases in the last 12 months";
}
