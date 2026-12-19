"use client";

import Link from "next/link";
import { ArrowRight, PackagePlus, PiggyBank, Plus, ReceiptIndianRupee, TriangleAlert, Undo2 } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { customerStats } from "@/lib/admin/customers";
import { bounds, saleNet, summary, totalBalance } from "@/lib/admin/money";
import { fmtAgo, isLive, lineTotal, nameOf, totalStock, TYPE_LABEL, useDB, type DB } from "@/lib/admin/db";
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

  const online = db.sessions.filter((s) => s.kind === "customer" && isLive(s, now));
  const today = db.sales.filter((s) => s.at >= startOfToday());
  const todayTotal = today.reduce((a, s) => a + lineTotal(s.items), 0);
  const soldOut = db.products.filter((p) => totalStock(p) === 0);
  const low = db.products.filter((p) => totalStock(p) > 0 && totalStock(p) <= 2);
  const units = db.products.reduce((a, p) => a + totalStock(p), 0);
  const unpaid = db.sales.filter((s) => s.paymentStatus === "unpaid");
  const unpaidAmount = unpaid.reduce((a, s) => a + saleNet(db, s), 0);
  const month = bounds("month", now);
  const newCustomers = db.customers.filter((c) => c.createdAt >= month.start).length;

  if (session.role === "staff") {
    return (
      <div className="flex flex-col gap-4 sm:gap-6">
        <PageHeader title={hello} description="Products, photos and stock for all warehouses." />
        <QuickActions
          items={[
            { href: `${ADMIN_BASE}/products?new=1`, label: "Add product", icon: Plus, dark: true },
            { href: `${ADMIN_BASE}/stock`, label: "Add stock", icon: PackagePlus },
          ]}
        />
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Stat label="Products" value={db.products.length} />
          <Stat label="Units in stock" value={units} />
          <Stat label="Low stock" value={low.length} hint="2 or fewer left" />
          <Stat label="Sold out" value={soldOut.length} tone="dark" />
        </div>
        <StockAlerts db={db} />
      </div>
    );
  }

  const inMonth = summary(db, month.start, month.end);
  const isSuper = session.role === "super";

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader title={hello} description={isSuper ? "Everything at a glance." : "Record sales and returns, and keep the books."} />
      <QuickActions
        items={[
          { href: `${ADMIN_BASE}/sales?new=1`, label: "Record sale", icon: ReceiptIndianRupee, dark: true },
          { href: `${ADMIN_BASE}/returns?new=1`, label: "Record return", icon: Undo2 },
          { href: `${ADMIN_BASE}/money?add=1`, label: "Add expense", icon: PiggyBank },
        ]}
      />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Stat label="Sales today" value={formatPrice(todayTotal)} hint={`${today.length} ${today.length === 1 ? "sale" : "sales"}`} tone="dark" />
        <Stat label="Not paid" value={formatPrice(unpaidAmount)} hint={`${unpaid.length} ${unpaid.length === 1 ? "sale" : "sales"}`} tone={unpaid.length ? "accent" : "plain"} />
        {isSuper ? (
          <>
            <Stat label="Customers online" value={online.length} hint={`${db.customers.length} customers in all`} />
            <Stat label="New customers" value={newCustomers} hint="this month" />
          </>
        ) : (
          <>
            <Stat label="Income this month" value={formatPrice(inMonth.income)} />
            <Stat label="Expense this month" value={formatPrice(inMonth.expense)} />
          </>
        )}
      </div>

      <Link
        href={`${ADMIN_BASE}/money`}
        className="flex items-center gap-3 rounded-[1.25rem] border border-line bg-white p-4 transition-colors hover:border-slate/50 sm:gap-4 sm:p-5"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-ink text-paper sm:size-12">
          <PiggyBank className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-[0.12em] text-slate">Money in all accounts</span>
          <span className="block text-xl font-extrabold sm:text-2xl">{formatPrice(totalBalance(db))}</span>
        </span>
        <span className="hidden text-right text-sm font-semibold sm:block">
          <span className="block text-[#14532d]">+ {formatPrice(inMonth.income)} in</span>
          <span className="block text-[#8c1d18]">− {formatPrice(inMonth.expense)} out</span>
          <span className="block text-xs text-slate">this month</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-slate" aria-hidden />
      </Link>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
        <RecentSales db={db} />
        {isSuper ? <StockAlerts db={db} /> : <UnpaidList db={db} />}
      </div>
      {isSuper && <TopCustomers db={db} />}
    </div>
  );
}

function QuickActions({ items }: { items: { href: string; label: string; icon: typeof PackagePlus; dark?: boolean }[] }) {
  return (
    <div className={`grid gap-2 sm:gap-3 ${items.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {items.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={`flex flex-col items-start gap-2 rounded-[1.25rem] border p-3 transition-colors sm:flex-row sm:items-center sm:gap-4 sm:p-4 ${
            a.dark ? "border-ink bg-ink text-paper hover:bg-ink-3" : "border-line bg-white text-ink hover:border-slate/50"
          }`}
        >
          <span className={`flex size-9 items-center justify-center rounded-xl sm:size-11 ${a.dark ? "bg-ink-3" : "bg-paper"}`}>
            <a.icon className="size-[1.1rem] sm:size-5" aria-hidden />
          </span>
          <span className="text-[0.82rem] font-extrabold leading-tight sm:flex-1 sm:text-base">{a.label}</span>
          <ArrowRight className="hidden size-5 sm:block" aria-hidden />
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
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{s.customerName}</span>
                <span className="block text-xs font-semibold text-slate">
                  #{s.no} · {fmtAgo(s.at)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="text-sm font-extrabold">{formatPrice(lineTotal(s.items))}</span>
                <Badge tone={s.paymentStatus === "paid" ? "ok" : "warn"}>{s.paymentStatus === "paid" ? "Paid" : "Not paid"}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function UnpaidList({ db }: { db: DB }) {
  const list = db.sales.filter((s) => s.paymentStatus === "unpaid").sort((a, b) => a.at - b.at).slice(0, 5);
  return (
    <Card>
      <CardHeader
        title="Not paid yet"
        action={
          <Link href={`${ADMIN_BASE}/sales`} className="text-sm font-bold text-ink underline-offset-4 hover:underline">
            Open sales
          </Link>
        }
      />
      {list.length === 0 ? (
        <Empty title="Everything is paid" />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{s.customerName}</span>
                <span className="block text-xs font-semibold text-slate">
                  #{s.no} · {fmtAgo(s.at)}
                </span>
              </span>
              <span className="text-sm font-extrabold">{formatPrice(saleNet(db, s))}</span>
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
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <Thumb src={p.photos[0]} className="size-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{p.name}</span>
                <span className="block text-xs font-semibold text-slate">
                  {p.code} · {nameOf(db.brands, p.brandId)}
                </span>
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

function TopCustomers({ db }: { db: DB }) {
  const rows = db.customers
    .map((c) => ({ c, s: customerStats(db, c.id) }))
    .filter((x) => x.s.orderCount > 0)
    .sort((a, b) => b.s.spent - a.s.spent)
    .slice(0, 5);
  return (
    <Card>
      <CardHeader
        title="Top customers"
        action={
          <Link href={`${ADMIN_BASE}/customers`} className="text-sm font-bold text-ink underline-offset-4 hover:underline">
            All customers
          </Link>
        }
      />
      {rows.length === 0 ? (
        <Empty title="No purchases yet" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map(({ c, s }) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{c.name}</span>
                <span className="block text-xs font-semibold text-slate">
                  {TYPE_LABEL[c.type]} · {s.orderCount} {s.orderCount === 1 ? "order" : "orders"}
                </span>
              </span>
              <span className="text-sm font-extrabold">{formatPrice(s.spent)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
