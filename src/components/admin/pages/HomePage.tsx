"use client";

import Link from "next/link";
import { ArrowRight, PackagePlus, ReceiptIndianRupee, TriangleAlert, Undo2, UserCheck } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { isLive, lineTotal, nameOf, totalStock, TYPE_LABEL, useDB, type DB } from "@/lib/admin/db";
import { formatPrice } from "@/lib/catalogue";
import { ADMIN_BASE } from "../nav";
import { Badge, Card, CardHeader, Empty, PageHeader, Stat, Thumb, useNow } from "../ui";

const startOfToday = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime();

export function HomePage() {
  const session = useAdminSession();
  const db = useDB();
  const now = useNow(5000);
  if (!db || !session) return null;
  const hello = `Hello, ${session.name}`;

  const pending = db.requests.filter((r) => r.status === "pending");
  const online = db.sessions.filter((s) => s.kind === "customer" && isLive(s, now));
  const today = db.sales.filter((s) => s.at >= startOfToday());
  const todayTotal = today.reduce((a, s) => a + lineTotal(s.items), 0);
  const soldOut = db.products.filter((p) => totalStock(p) === 0);
  const low = db.products.filter((p) => totalStock(p) > 0 && totalStock(p) <= 2);
  const units = db.products.reduce((a, p) => a + totalStock(p), 0);

  if (session.role === "staff") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={hello} description="Products, photos and stock for all 3 warehouses." />
        <QuickActions
          items={[
            { href: `${ADMIN_BASE}/products?new=1`, label: "Add product", icon: PackagePlus, dark: true },
            { href: `${ADMIN_BASE}/stock`, label: "Add stock", icon: PackagePlus },
          ]}
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Products" value={db.products.length} />
          <Stat label="Units in stock" value={units} />
          <Stat label="Low stock" value={low.length} hint="2 or fewer left" />
          <Stat label="Sold out" value={soldOut.length} tone="dark" />
        </div>
        <StockAlerts db={db} />
      </div>
    );
  }

  if (session.role === "accounts") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={hello} description="Record sales and goods returns." />
        <QuickActions
          items={[
            { href: `${ADMIN_BASE}/sales?new=1`, label: "Record sale", icon: ReceiptIndianRupee, dark: true },
            { href: `${ADMIN_BASE}/returns?new=1`, label: "Record return", icon: Undo2 },
          ]}
        />
        <TodayByMode db={db} />
        <RecentSales db={db} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={hello} description="Everything at a glance." />
      {pending.length > 0 && (
        <Link
          href={`${ADMIN_BASE}/approvals`}
          className="flex items-center gap-4 rounded-[1.5rem] bg-sky p-5 text-ink transition-colors hover:bg-[#8cbaff]"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-ink text-paper">
            <UserCheck className="size-6" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block text-lg font-extrabold">
              {pending.length} {pending.length === 1 ? "person is" : "people are"} waiting for approval
            </span>
            <span className="block text-sm font-semibold text-ink/70">Requests cancel after 2 minutes</span>
          </span>
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Waiting approval" value={pending.length} tone={pending.length ? "accent" : "plain"} />
        <Stat label="Customers online" value={online.length} />
        <Stat label="Sales today" value={formatPrice(todayTotal)} hint={`${today.length} ${today.length === 1 ? "sale" : "sales"}`} tone="dark" />
        <Stat label="Sold out" value={soldOut.length} hint={`${units} units in stock`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <RecentSales db={db} />
        <StockAlerts db={db} />
      </div>
    </div>
  );
}

function QuickActions({
  items,
}: {
  items: { href: string; label: string; icon: typeof PackagePlus; dark?: boolean }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={`flex items-center gap-4 rounded-[1.5rem] border p-5 transition-colors ${
            a.dark ? "border-ink bg-ink text-paper hover:bg-ink-3" : "border-line bg-white text-ink hover:border-slate/50"
          }`}
        >
          <span className={`flex size-12 items-center justify-center rounded-2xl ${a.dark ? "bg-ink-3" : "bg-paper"}`}>
            <a.icon className="size-6" aria-hidden />
          </span>
          <span className="flex-1 text-lg font-extrabold">{a.label}</span>
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      ))}
    </div>
  );
}

function RecentSales({ db }: { db: DB }) {
  const sales = [...db.sales].sort((a, b) => b.at - a.at).slice(0, 5);
  return (
    <Card>
      <CardHeader
        title="Latest sales"
        action={
          <Link href={`${ADMIN_BASE}/sales`} className="text-sm font-bold text-ink underline-offset-4 hover:underline">
            See all
          </Link>
        }
      />
      {sales.length === 0 ? (
        <Empty title="No sales yet" />
      ) : (
        <ul className="divide-y divide-line">
          {sales.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{s.customerName}</span>
                <span className="block text-xs font-semibold text-slate">
                  #{s.no} · {TYPE_LABEL[s.customerType]} · {nameOf(db.paymentModes, s.paymentModeId)}
                </span>
              </span>
              <span className="text-sm font-extrabold">{formatPrice(lineTotal(s.items))}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StockAlerts({ db }: { db: DB }) {
  const list = db.products
    .map((p) => ({ p, t: totalStock(p) }))
    .filter((x) => x.t <= 2)
    .sort((a, b) => a.t - b.t)
    .slice(0, 6);
  return (
    <Card>
      <CardHeader
        title="Running out"
        action={
          <Link href={`${ADMIN_BASE}/stock`} className="text-sm font-bold text-ink underline-offset-4 hover:underline">
            Open stock
          </Link>
        }
      />
      {list.length === 0 ? (
        <Empty title="All products have stock" />
      ) : (
        <ul className="divide-y divide-line">
          {list.map(({ p, t }) => (
            <li key={p.id} className="flex items-center gap-3 px-5 py-3">
              <Thumb src={p.photos[0]} className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{p.name}</span>
                <span className="block text-xs font-semibold text-slate">{p.code}</span>
              </span>
              {t === 0 ? (
                <Badge tone="dark">
                  <TriangleAlert className="size-3" aria-hidden /> Sold out
                </Badge>
              ) : (
                <Badge tone="warn">{t} left</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TodayByMode({ db }: { db: DB }) {
  const t0 = startOfToday();
  const today = db.sales.filter((s) => s.at >= t0);
  const total = today.reduce((a, s) => a + lineTotal(s.items), 0);
  const byMode = db.paymentModes
    .map((m) => ({ m, sum: today.filter((s) => s.paymentModeId === m.id).reduce((a, s) => a + lineTotal(s.items), 0) }))
    .filter((x) => x.sum > 0);
  const returnsToday = db.returns.filter((r) => r.at >= t0);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Sales today" value={formatPrice(total)} hint={`${today.length} ${today.length === 1 ? "sale" : "sales"}`} tone="dark" />
      {byMode.slice(0, 2).map(({ m, sum }) => (
        <Stat key={m.id} label={m.name} value={formatPrice(sum)} hint="today" />
      ))}
      <Stat label="Returns today" value={returnsToday.length} />
    </div>
  );
}
