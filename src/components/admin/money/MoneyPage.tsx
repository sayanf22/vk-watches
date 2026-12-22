"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, CalendarDays, List, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import { act, useAction } from "@/lib/admin/api";
import { useAdminSession } from "@/lib/admin/auth";
import { fmtDate, useDB, type DB, type Recurring, type Txn, type TxnKind } from "@/lib/admin/db";
import {
  ACCOUNT_GROUP_LABEL,
  accountBalance,
  budgetRows,
  buckets,
  bounds,
  byCategory,
  summary,
  totalBalance,
  type PeriodKind,
} from "@/lib/admin/money";
import { formatPrice } from "@/lib/catalogue";
import { BarChart, compactMoney, Donut, Progress } from "../charts";
import { Badge, Button, Card, CardHeader, ConfirmDialog, Empty, PageHeader, Segments, Select, Stat, toast, useNow } from "../ui";
import { AccountForm, BudgetForm, CategoryManager, KIND_LABEL, KindIcon, PeriodBar, toInputDate, TxnForm } from "./MoneyParts";

type Tab = "records" | "stats" | "accounts" | "budget" | "repeat";

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const catName = (d: DB, id?: string) => d.moneyCategories.find((c) => c.id === id)?.name ?? "Uncategorised";
const accName = (d: DB, id?: string) => d.accounts.find((a) => a.id === id)?.name ?? "Removed account";

type FormState = { txn: Txn | null; preset?: { kind?: TxnKind; accountId?: string; date?: number } } | null;

export function MoneyPage() {
  const db = useDB();
  const [tab, setTab] = useState<Tab>("records");
  const [form, setForm] = useState<FormState>(() => {
    if (typeof window === "undefined") return null;
    const yes = new URLSearchParams(window.location.search).get("add") === "1";
    if (yes) history.replaceState(history.state, "", window.location.pathname);
    return yes ? { txn: null, preset: { kind: "expense" } } : null;
  });
  const role = useAdminSession()?.role;
  // Post repeating entries that fell due since the last cron run (the cron does it every 15 minutes too).
  useEffect(() => {
    if (role === "super" || role === "accounts") act("money.runDue", {}).catch(() => {});
  }, [role]);
  if (!db) return null;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Money Manager"
        helpKey={`money-${tab}`}
        description="Money in, money out, and what is in each account. Paid sales and refunds are posted here by themselves."
        actions={
          <Button onClick={() => setForm({ txn: null })}>
            <Plus className="size-4" aria-hidden /> Add entry
          </Button>
        }
      />
      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        <Segments
          value={tab}
          onChange={setTab}
          options={[
            { value: "records", label: "Records" },
            { value: "stats", label: "Stats" },
            { value: "accounts", label: "Accounts" },
            { value: "budget", label: "Budget" },
            { value: "repeat", label: "Repeat", count: db.recurring.filter((r) => r.active).length || undefined },
          ]}
        />
      </div>

      {tab === "records" && <Records db={db} onForm={setForm} />}
      {tab === "stats" && <Stats db={db} />}
      {tab === "accounts" && <Accounts db={db} onForm={setForm} />}
      {tab === "budget" && <Budget db={db} />}
      {tab === "repeat" && <RepeatList db={db} onAdd={() => setForm({ txn: null })} />}

      {form && <TxnForm key={form.txn?.id ?? "new"} txn={form.txn} preset={form.preset} onClose={() => setForm(null)} />}
    </div>
  );
}

/* ---------- Records ---------- */

function TxnRow({ db, t, onOpen }: { db: DB; t: Txn; onOpen: () => void }) {
  const title = t.kind === "transfer" ? `${accName(db, t.accountId)} → ${accName(db, t.toAccountId)}` : catName(db, t.categoryId);
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-paper/60 sm:px-5">
        <KindIcon kind={t.kind} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-bold">{title}</span>
            {t.source === "sale" && <Badge tone="accent">Sale</Badge>}
            {t.source === "refund" && <Badge tone="warn">Refund</Badge>}
            {t.source === "recurring" && <Badge>Repeat</Badge>}
          </span>
          <span className="block truncate text-xs font-semibold text-slate">
            {t.note || "No note"}
            {t.kind !== "transfer" ? ` · ${accName(db, t.accountId)}` : ""}
          </span>
        </span>
        <span className={`shrink-0 text-sm font-extrabold ${t.kind === "income" ? "text-[#14532d]" : t.kind === "expense" ? "text-[#8c1d18]" : "text-ink"}`}>
          {t.kind === "income" ? "+" : t.kind === "expense" ? "−" : ""}
          {formatPrice(t.amount)}
        </span>
      </button>
    </li>
  );
}

function DayGroups({ db, list, onOpen }: { db: DB; list: Txn[]; onOpen: (t: Txn) => void }) {
  const days = useMemo(() => {
    const m = new Map<string, Txn[]>();
    for (const t of [...list].sort((a, b) => b.at - a.at)) {
      const k = toInputDate(t.at);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()];
  }, [list]);
  if (days.length === 0) return <Empty title="No entries" />;
  return (
    <div>
      {days.map(([k, items]) => {
        const inc = items.filter((t) => t.kind === "income").reduce((a, t) => a + t.amount, 0);
        const exp = items.filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);
        return (
          <section key={k}>
            <div className="flex items-center justify-between gap-3 border-y border-line bg-paper/70 px-3 py-1.5 text-xs font-bold text-slate first:border-t-0 sm:px-5">
              <span>{dayFmt.format(items[0].at)}</span>
              <span className="flex gap-3">
                {inc > 0 && <span className="text-[#14532d]">+{formatPrice(inc)}</span>}
                {exp > 0 && <span className="text-[#8c1d18]">−{formatPrice(exp)}</span>}
              </span>
            </div>
            <ul className="divide-y divide-line">
              {items.map((t) => (
                <TxnRow key={t.id} db={db} t={t} onOpen={() => onOpen(t)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Records({ db, onForm }: { db: DB; onForm: (f: FormState) => void }) {
  const [anchor, setAnchor] = useState(() => Date.now());
  const [view, setView] = useState<"list" | "calendar">("list");
  const [kind, setKind] = useState<"all" | TxnKind>("all");
  const [account, setAccount] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const { start, end } = bounds("month", anchor);
  const sum = summary(db, start, end);

  const inMonth = useMemo(
    () =>
      db.txns.filter(
        (t) => t.at >= start && t.at < end && (kind === "all" || t.kind === kind) && (!account || t.accountId === account || t.toAccountId === account),
      ),
    [db.txns, start, end, kind, account],
  );
  const open = (t: Txn) => onForm({ txn: t });

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Income" value={compactMoney(sum.income)} hint={formatPrice(sum.income)} />
        <Stat label="Expense" value={compactMoney(sum.expense)} hint={formatPrice(sum.expense)} />
        <Stat label="Net" value={`${sum.net < 0 ? "−" : ""}${compactMoney(Math.abs(sum.net))}`} hint={sum.net >= 0 ? "saved" : "overspent"} tone="dark" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <PeriodBar kind="month" anchor={anchor} onAnchor={(t) => { setAnchor(t); setDay(null); }} />
        <span className="ml-auto inline-flex gap-1 rounded-full border border-line bg-white p-1">
          {([["list", List, "List"], ["calendar", CalendarDays, "Calendar"]] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${view === v ? "bg-ink text-paper" : "hover:bg-paper"}`}>
              <Icon className="size-4" aria-hidden /> <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segments
          value={kind}
          onChange={setKind}
          options={[{ value: "all", label: "All" }, ...(["income", "expense", "transfer"] as const).map((k) => ({ value: k as "all" | TxnKind, label: KIND_LABEL[k] }))]}
        />
        <Select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Account" className="w-44 [&_select]:h-10 [&_select]:rounded-full [&_select]:text-sm [&_select]:font-bold">
          <option value="">All accounts</option>
          {db.accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </Select>
      </div>

      {view === "list" ? (
        <Card className="overflow-hidden">
          <DayGroups db={db} list={inMonth} onOpen={open} />
        </Card>
      ) : (
        <>
          <CalendarGrid db={db} anchor={anchor} list={inMonth} selected={day} onSelect={setDay} />
          {day && (
            <Card className="overflow-hidden">
              <CardHeader
                title={dayFmt.format(new Date(`${day}T12:00:00`))}
                action={
                  <Button size="sm" variant="secondary" onClick={() => onForm({ txn: null, preset: { date: new Date(`${day}T12:00:00`).getTime() } })}>
                    <Plus className="size-4" aria-hidden /> Add
                  </Button>
                }
              />
              <DayGroups db={db} list={inMonth.filter((t) => toInputDate(t.at) === day)} onOpen={open} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function CalendarGrid({ db, anchor, list, selected, onSelect }: { db: DB; anchor: number; list: Txn[]; selected: string | null; onSelect: (d: string | null) => void }) {
  const { start, end } = bounds("month", anchor);
  const first = new Date(start);
  const lead = (first.getDay() + 6) % 7;
  const days = Math.round((end - start) / 86_400_000);
  const per = new Map<string, { inc: number; exp: number }>();
  for (const t of list) {
    if (t.kind === "transfer") continue;
    const k = toInputDate(t.at);
    const e = per.get(k) ?? { inc: 0, exp: 0 };
    if (t.kind === "income") e.inc += t.amount;
    else e.exp += t.amount;
    per.set(k, e);
  }
  const todayKey = toInputDate(useNow(60_000));
  void db;
  return (
    <Card className="p-2 sm:p-3">
      <div className="grid grid-cols-7 gap-px text-center text-[0.65rem] font-bold uppercase tracking-[0.08em] text-slate sm:text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d} className="py-1">{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }).map((_, i) => (
          <span key={`l${i}`} />
        ))}
        {Array.from({ length: days }).map((_, i) => {
          const dt = new Date(first.getFullYear(), first.getMonth(), i + 1);
          const k = toInputDate(dt.getTime());
          const e = per.get(k);
          const sel = selected === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onSelect(sel ? null : k)}
              aria-pressed={sel}
              aria-label={`${dayFmt.format(dt)}${e ? `, income ${e.inc}, expense ${e.exp}` : ""}`}
              className={`flex min-h-[3.4rem] flex-col items-center rounded-lg border px-0.5 py-1 text-center transition-colors sm:min-h-[4.5rem] ${
                sel ? "border-ink bg-ink text-paper" : k === todayKey ? "border-sky bg-[#eef4ff]" : "border-transparent hover:bg-paper"
              }`}
            >
              <span className="text-[0.78rem] font-extrabold sm:text-sm">{i + 1}</span>
              {e?.inc ? <span className={`text-[0.58rem] font-bold sm:text-[0.7rem] ${sel ? "text-[#7fd4a8]" : "text-[#14532d]"}`}>{compactMoney(e.inc)}</span> : null}
              {e?.exp ? <span className={`text-[0.58rem] font-bold sm:text-[0.7rem] ${sel ? "text-[#ff8a80]" : "text-[#8c1d18]"}`}>{compactMoney(e.exp)}</span> : null}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Stats ---------- */

function Stats({ db }: { db: DB }) {
  const [kind, setKind] = useState<PeriodKind>("month");
  const [anchor, setAnchor] = useState(() => Date.now());
  const [what, setWhat] = useState<"expense" | "income">("expense");
  const { start, end } = bounds(kind, anchor);
  const sum = summary(db, start, end);
  const cats = byCategory(db, start, end, what);
  const total = cats.reduce((a, c) => a + c.amount, 0);
  const bars = buckets(db, kind, anchor);
  const slices = cats.map((c) => ({ label: catName(db, c.categoryId), value: c.amount }));

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <PeriodBar kind={kind} anchor={anchor} onAnchor={setAnchor} kinds={["week", "month", "year"]} onKind={setKind} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Income" value={compactMoney(sum.income)} hint={formatPrice(sum.income)} />
        <Stat label="Expense" value={compactMoney(sum.expense)} hint={formatPrice(sum.expense)} />
        <Stat label="Net" value={`${sum.net < 0 ? "−" : ""}${compactMoney(Math.abs(sum.net))}`} hint={sum.net >= 0 ? "saved" : "overspent"} tone="dark" />
      </div>
      <Card className="p-3 sm:p-4">
        <p className="mb-2 text-sm font-extrabold">{kind === "week" ? "Each day" : kind === "month" ? "Each day of the month" : "Each month"}</p>
        <BarChart
          data={bars.map((b) => ({ label: b.label, a: b.income, b: b.expense, hint: `${b.label}: in ${formatPrice(b.income)}, out ${formatPrice(b.expense)}` }))}
          height={150}
          colorA="#2f9d64"
          colorB="#c0554f"
          legend={["Income", "Expense"]}
          labelEvery={kind === "month" ? 5 : 1}
        />
      </Card>
      <Card className="p-3 sm:p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-extrabold">By category</p>
          <Segments value={what} onChange={setWhat} options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} />
        </div>
        {cats.length === 0 ? (
          <Empty title={`No ${what} in this period`} />
        ) : (
          <>
            <Donut slices={slices} centerLabel={what === "expense" ? "Spent" : "Earned"} centerValue={compactMoney(total)} />
            <ul className="mt-5 space-y-3 border-t border-line pt-4">
              {cats.map((c) => (
                <li key={c.categoryId}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-bold">{catName(db, c.categoryId)}</span>
                    <span className="font-extrabold">{formatPrice(c.amount)}</span>
                  </div>
                  <Progress value={c.amount} max={cats[0].amount} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

/* ---------- Accounts ---------- */

function Accounts({ db, onForm }: { db: DB; onForm: (f: FormState) => void }) {
  const [edit, setEdit] = useState<string | "new" | null>(null);
  const month = bounds("month", useNow(60_000));
  const groups = (Object.keys(ACCOUNT_GROUP_LABEL) as (keyof typeof ACCOUNT_GROUP_LABEL)[]).filter((g) => db.accounts.some((a) => a.group === g));
  const total = totalBalance(db);
  const acc = db.accounts.find((a) => a.id === edit) ?? null;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-[1.25rem] bg-ink p-4 text-paper sm:p-5">
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-[0.12em] text-mist">Total in all accounts</span>
          <span className="block text-2xl font-extrabold sm:text-3xl">{formatPrice(total)}</span>
        </span>
        <span className="flex gap-2">
          <Button variant="accent" onClick={() => onForm({ txn: null, preset: { kind: "transfer" } })} disabled={db.accounts.filter((a) => a.active).length < 2}>
            <ArrowLeftRight className="size-4" aria-hidden /> Transfer
          </Button>
          <Button variant="secondary" onClick={() => setEdit("new")}>
            <Plus className="size-4" aria-hidden /> Account
          </Button>
        </span>
      </div>
      {groups.map((g) => (
        <Card key={g} className="overflow-hidden">
          <CardHeader title={ACCOUNT_GROUP_LABEL[g]} />
          <ul className="divide-y divide-line">
            {db.accounts.filter((a) => a.group === g).map((a) => {
              const bal = accountBalance(db, a.id);
              const m = db.txns.filter((t) => t.at >= month.start && t.at < month.end);
              const inn = m.filter((t) => (t.kind === "income" && t.accountId === a.id) || (t.kind === "transfer" && t.toAccountId === a.id)).reduce((s, t) => s + t.amount, 0);
              const out = m.filter((t) => (t.kind === "expense" && t.accountId === a.id) || (t.kind === "transfer" && t.accountId === a.id)).reduce((s, t) => s + t.amount, 0);
              return (
                <li key={a.id} className={`flex items-center gap-3 px-3 py-3 sm:px-5 ${a.active ? "" : "opacity-60"}`}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-extrabold">{a.name}</span>
                      {!a.active && <Badge>Not in use</Badge>}
                    </span>
                    <span className="block text-xs font-semibold text-slate">
                      This month: <span className="text-[#14532d]">+{formatPrice(inn)}</span> · <span className="text-[#8c1d18]">−{formatPrice(out)}</span>
                    </span>
                  </span>
                  <span className={`text-base font-extrabold ${bal < 0 ? "text-[#b3261e]" : ""}`}>{formatPrice(bal)}</span>
                  <Button size="sm" variant="ghost" aria-label={`Edit ${a.name}`} onClick={() => setEdit(a.id)}>
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
      <p className="px-1 text-xs font-semibold text-slate">A balance is the opening balance plus everything that went in, minus everything that came out. It is worked out every time, so it can&apos;t drift.</p>
      {edit && <AccountForm key={edit} account={acc} onClose={() => setEdit(null)} />}
    </div>
  );
}

/* ---------- Budget ---------- */

function Budget({ db }: { db: DB }) {
  const [anchor, setAnchor] = useState(() => Date.now());
  const [setting, setSetting] = useState<{ id: string; label: string } | null>(null);
  const [cats, setCats] = useState(false);
  const { total, rows } = budgetRows(db, anchor);
  const unbudgeted = db.moneyCategories.filter((c) => c.kind === "expense" && !c.system && !(db.budgets[c.id] > 0));
  const { start, end } = bounds("month", anchor);
  const spentBy = new Map(byCategory(db, start, end, "expense").map((x) => [x.categoryId, x.amount]));

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <PeriodBar kind="month" anchor={anchor} onAnchor={setAnchor} />
        <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setCats(true)}>
          <Settings2 className="size-4" aria-hidden /> Categories
        </Button>
      </div>
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <span>
            <span className="block text-xs font-bold uppercase tracking-[0.12em] text-slate">Total monthly budget</span>
            <span className="block text-xl font-extrabold">{total.budget > 0 ? formatPrice(total.budget) : "Not set"}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => setSetting({ id: "total", label: "all spending" })}>
            {total.budget > 0 ? "Change" : "Set budget"}
          </Button>
        </div>
        {total.budget > 0 ? (
          <div className="mt-3">
            <Progress value={total.spent} max={total.budget} />
            <p className={`mt-1.5 text-sm font-bold ${total.spent > total.budget ? "text-[#b3261e]" : ""}`}>
              {formatPrice(total.spent)} spent · {total.spent > total.budget ? `${formatPrice(total.spent - total.budget)} over` : `${formatPrice(total.budget - total.spent)} left`}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate">Set a total to see how much of the month&apos;s budget is used.</p>
        )}
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title="By category" />
        {rows.length === 0 ? (
          <Empty title="No category budgets yet">Add one below, for example Transport or Marketing.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-extrabold">{r.name}</span>
                  <span className="flex items-center gap-2">
                    <span className={`font-bold ${r.spent > r.budget ? "text-[#b3261e]" : ""}`}>
                      {formatPrice(r.spent)} <span className="font-semibold text-slate">/ {formatPrice(r.budget)}</span>
                    </span>
                    <Button size="sm" variant="ghost" aria-label={`Change ${r.name} budget`} onClick={() => setSetting({ id: r.id, label: r.name })}>
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                  </span>
                </div>
                <div className="mt-1.5"><Progress value={r.spent} max={r.budget} /></div>
              </li>
            ))}
          </ul>
        )}
        {unbudgeted.length > 0 && (
          <div className="border-t border-line p-3">
            <p className="mb-2 px-1 text-xs font-bold uppercase tracking-[0.1em] text-slate">Add a budget for</p>
            <div className="flex flex-wrap gap-1.5">
              {unbudgeted.map((c) => (
                <button key={c.id} type="button" onClick={() => setSetting({ id: c.id, label: c.name })} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-bold hover:border-slate/50">
                  <Plus className="size-3.5" aria-hidden /> {c.name}
                  {spentBy.get(c.id) ? <span className="text-xs font-semibold text-slate">{compactMoney(spentBy.get(c.id)!)}</span> : null}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>
      {setting && <BudgetForm key={setting.id} id={setting.id} label={setting.label} onClose={() => setSetting(null)} />}
      {cats && <CategoryManager onClose={() => setCats(false)} />}
    </div>
  );
}

/* ---------- Repeat ---------- */

const REPEAT_LABEL = { weekly: "Every week", monthly: "Every month", yearly: "Every year" } as const;

function RepeatList({ db, onAdd }: { db: DB; onAdd: () => void }) {
  const [del, setDel] = useState<Recurring | null>(null);
  const [run, busy] = useAction();
  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">
        Repeating entries are posted by themselves on their due date (checked every 15 minutes, and when you open Money Manager). Each date is posted only once.
      </p>
      <Card className="overflow-hidden">
        <CardHeader title="Repeating entries" action={<Button size="sm" onClick={onAdd}><Plus className="size-4" aria-hidden /> Add</Button>} />
        {db.recurring.length === 0 ? (
          <Empty title="Nothing repeats yet">Rent, salary or a monthly transfer. Tap Add entry and switch on Repeat.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {db.recurring.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-3 sm:px-5">
                <KindIcon kind={r.kind} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold">{r.kind === "transfer" ? `${accName(db, r.accountId)} → ${accName(db, r.toAccountId)}` : catName(db, r.categoryId)}</span>
                    <Badge tone={r.active ? "ok" : "plain"}>{r.active ? REPEAT_LABEL[r.repeat] : "Paused"}</Badge>
                  </span>
                  <span className="block truncate text-xs font-semibold text-slate">
                    {r.note || "No note"} · next {r.active ? fmtDate(r.nextAt) : "-"}
                  </span>
                </span>
                <span className="text-sm font-extrabold">{formatPrice(r.amount)}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void run("recurring.toggle", { id: r.id, active: !r.active })}
                >
                  {r.active ? "Pause" : "Resume"}
                </Button>
                <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => setDel(r)}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ConfirmDialog
        open={!!del}
        title="Stop this repeating entry?"
        confirmLabel="Yes, stop it"
        tone="danger"
        onClose={() => setDel(null)}
        onConfirm={async () => {
          if (!(await run("recurring.delete", { id: del!.id }))) return false;
          toast("Repeating entry removed. Entries already posted stay.");
        }}
      >
        <p className="text-sm text-slate">Nothing new is posted from now on. Entries it already posted stay in your records.</p>
      </ConfirmDialog>
    </div>
  );
}
