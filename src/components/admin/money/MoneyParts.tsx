"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Lock, Repeat2, Trash2 } from "lucide-react";
import { byLine, useAdminSession } from "@/lib/admin/auth";
import { fmtDate, uid, useDB, writeDB, type Account, type AccountGroup, type Repeat, type Txn, type TxnKind } from "@/lib/admin/db";
import { ACCOUNT_GROUP_LABEL, accountBalance, bounds, periodLabel, runRecurring, shiftPeriod, type PeriodKind } from "@/lib/admin/money";
import { formatPrice } from "@/lib/catalogue";
import { Button, ConfirmDialog, Field, Input, Modal, Segments, Select, Textarea, Toggle, toast, useNow } from "../ui";

const pad = (n: number) => String(n).padStart(2, "0");
export const toInputDate = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** Today keeps the current time (so the order of the day is right); other days sit at noon. */
export const fromInputDate = (s: string, now = Date.now()) => {
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return now;
  return s === toInputDate(now) ? now : new Date(y, m - 1, d, 12).getTime();
};

export const KIND_LABEL: Record<TxnKind, string> = { income: "Income", expense: "Expense", transfer: "Transfer" };

/* ---------- period navigator ---------- */

export function PeriodBar({
  kind,
  anchor,
  onAnchor,
  kinds,
  onKind,
}: {
  kind: PeriodKind;
  anchor: number;
  onAnchor: (t: number) => void;
  kinds?: PeriodKind[];
  onKind?: (k: PeriodKind) => void;
}) {
  const nowT = useNow(60_000);
  const isNow = bounds(kind, nowT).start === bounds(kind, anchor).start;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {kinds && onKind && (
        <Segments value={kind} onChange={onKind} options={kinds.map((k) => ({ value: k, label: k === "week" ? "Weekly" : k === "month" ? "Monthly" : "Yearly" }))} />
      )}
      <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1">
        <button type="button" aria-label="Previous" onClick={() => onAnchor(shiftPeriod(kind, anchor, -1))} className="flex size-8 items-center justify-center rounded-full hover:bg-paper">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="min-w-[8.5rem] px-1 text-center text-sm font-extrabold">{periodLabel(kind, anchor)}</span>
        <button type="button" aria-label="Next" onClick={() => onAnchor(shiftPeriod(kind, anchor, 1))} className="flex size-8 items-center justify-center rounded-full hover:bg-paper">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      {!isNow && (
        <Button size="sm" variant="secondary" onClick={() => onAnchor(Date.now())}>
          {kind === "week" ? "This week" : kind === "month" ? "This month" : "This year"}
        </Button>
      )}
    </div>
  );
}

/* ---------- add / edit an entry ---------- */

export function TxnForm({
  txn,
  preset,
  onClose,
}: {
  txn: Txn | null;
  preset?: { kind?: TxnKind; accountId?: string; date?: number };
  onClose: () => void;
}) {
  const db = useDB()!;
  const me = useAdminSession();
  const accounts = db.accounts.filter((a) => a.active || a.id === txn?.accountId || a.id === txn?.toAccountId);
  const locked = !!txn && (txn.source === "sale" || txn.source === "refund");

  const [kind, setKind] = useState<TxnKind>(txn?.kind ?? preset?.kind ?? "expense");
  const [amount, setAmount] = useState(txn ? String(txn.amount) : "");
  const [date, setDate] = useState(() => toInputDate(txn?.at ?? preset?.date ?? Date.now()));
  const [accountId, setAccountId] = useState(txn?.accountId ?? preset?.accountId ?? accounts[0]?.id ?? "");
  const [toId, setToId] = useState(txn?.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(txn?.categoryId ?? "");
  const [note, setNote] = useState(txn?.note ?? "");
  const [repeat, setRepeat] = useState(false);
  const [repeatKind, setRepeatKind] = useState<Repeat>("monthly");
  const [tried, setTried] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const cats = db.moneyCategories.filter((c) => c.kind === kind && (!c.system || c.id === txn?.categoryId));
  const amt = Number(amount.replace(/\D/g, "")) || 0;
  const to = toId && toId !== accountId ? toId : (accounts.find((a) => a.id !== accountId)?.id ?? "");
  const balance = accountId ? accountBalance(db, accountId) - (txn && txn.kind !== "income" && txn.accountId === accountId ? -txn.amount : 0) : 0;
  const errs = {
    amount: amt <= 0 ? "Enter the amount." : null,
    account: !accountId ? "Pick an account." : null,
    to: kind === "transfer" && (!to || to === accountId) ? "Pick a different account to send to." : null,
    category: kind !== "transfer" && !categoryId ? "Pick a category." : null,
  };
  const ok = !errs.amount && !errs.account && !errs.to && !errs.category;
  const overdraw = kind !== "income" && amt > 0 && balance - amt < 0;

  if (locked && txn) {
    return (
      <Modal open onClose={onClose} title="Entry from a sale" footer={<Button onClick={onClose}>Close</Button>}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-2xl bg-paper px-4 py-3 text-sm font-semibold">
            <Lock className="size-4 shrink-0" aria-hidden />
            {txn.source === "sale" ? "Posted by Sales when the sale was paid." : "Posted by Goods returns when the refund was recorded."} It can&apos;t be edited here, so the books always match your sales.
          </div>
          <dl className="space-y-1.5 text-sm">
            <Row k="Amount" v={formatPrice(txn.amount)} />
            <Row k="Account" v={db.accounts.find((a) => a.id === txn.accountId)?.name ?? "-"} />
            <Row k="Date" v={fmtDate(txn.at)} />
            <Row k="Details" v={txn.note} />
          </dl>
        </div>
      </Modal>
    );
  }

  const save = () => {
    setTried(true);
    if (!ok) return;
    const at = fromInputDate(date);
    const by = me ? byLine(me) : "";
    writeDB((d) => {
      const base = {
        kind, amount: amt, accountId, toAccountId: kind === "transfer" ? to : undefined,
        categoryId: kind === "transfer" ? undefined : categoryId, note: note.trim(),
      };
      if (txn) {
        const t = d.txns.find((x) => x.id === txn.id);
        if (!t) return false;
        Object.assign(t, base, { at });
      } else if (repeat) {
        d.recurring.push({ id: uid(), ...base, repeat: repeatKind, nextAt: at, anchorDay: new Date(at).getDate(), active: true, by });
        runRecurring(d, Date.now());
      } else {
        d.txns.push({ id: uid(), at, source: "manual", by, ...base });
      }
    });
    toast(txn ? "Entry saved" : repeat ? "Repeating entry set up" : "Entry saved");
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={txn ? "Edit entry" : "Add entry"}
      footer={
        <>
          {txn && (
            <Button variant="danger" className="mr-auto" onClick={() => setAskDelete(true)}>
              <Trash2 className="size-4" aria-hidden /> Delete
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segments
          value={kind}
          onChange={(k) => { setKind(k); setCategoryId(""); }}
          options={(["expense", "income", "transfer"] as const).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹)" error={tried ? errs.amount : null}>
            <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" placeholder="0" autoFocus className="text-lg font-extrabold" />
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div className={`grid gap-3 ${kind === "transfer" ? "grid-cols-1 sm:grid-cols-[1fr_auto_1fr] sm:items-end" : ""}`}>
          <Field label={kind === "transfer" ? "From account" : kind === "income" ? "Into account" : "Paid from account"} error={tried ? errs.account : null}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} · {formatPrice(accountBalance(db, a.id))}</option>
              ))}
            </Select>
          </Field>
          {kind === "transfer" && (
            <>
              <ArrowRight className="mx-auto hidden size-5 text-slate sm:mb-3.5 sm:block" aria-hidden />
              <Field label="To account" error={tried ? errs.to : null}>
                <Select value={to} onChange={(e) => setToId(e.target.value)}>
                  {accounts.filter((a) => a.id !== accountId).map((a) => (
                    <option key={a.id} value={a.id}>{a.name} · {formatPrice(accountBalance(db, a.id))}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        </div>
        {overdraw && (
          <p className="rounded-xl bg-[#fff4e0] px-3 py-2 text-xs font-semibold text-[#7a4b00]">
            This account has {formatPrice(Math.max(0, balance))}. After this entry its balance goes below zero. You can still save it.
          </p>
        )}
        {kind !== "transfer" && (
          <Field label="Category" error={tried ? errs.category : null}>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
              {cats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={categoryId === c.id}
                  onClick={() => setCategoryId(c.id)}
                  className={`h-9 rounded-full border px-3.5 text-sm font-bold transition-colors ${categoryId === c.id ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-slate/50"}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </Field>
        )}
        <Field label="Note (optional)">
          <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} className="min-h-14" placeholder={kind === "transfer" ? "e.g. Cash for the shop" : "e.g. Courier for the Delhi order"} />
        </Field>
        {!txn && (
          <div className="rounded-2xl border border-line p-3">
            <Toggle checked={repeat} onChange={setRepeat} label="Repeat this entry" hint="For rent, salary and other regular payments." />
            {repeat && (
              <div className="mt-2 flex flex-col gap-2">
                <Segments value={repeatKind} onChange={setRepeatKind} options={[{ value: "weekly", label: "Every week" }, { value: "monthly", label: "Every month" }, { value: "yearly", label: "Every year" }]} />
                <p className="text-xs font-semibold text-slate">The first one is dated {date ? fmtDate(fromInputDate(date)) : "above"}, then it repeats by itself.</p>
              </div>
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={askDelete}
        title="Delete this entry?"
        confirmLabel="Yes, delete"
        tone="danger"
        onClose={() => setAskDelete(false)}
        onConfirm={() => {
          writeDB((d) => {
            d.txns = d.txns.filter((t) => t.id !== txn!.id);
          });
          toast("Entry deleted");
          onClose();
        }}
      >
        <p className="text-sm text-slate">{formatPrice(txn?.amount ?? 0)} is taken out of the records and the account balance is corrected.</p>
      </ConfirmDialog>
    </Modal>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="font-semibold text-slate">{k}</dt>
      <dd className="text-right font-bold">{v}</dd>
    </div>
  );
}

/** Direction arrow used in lists. */
export function KindIcon({ kind }: { kind: TxnKind }) {
  const cls = kind === "income" ? "bg-[#e6f6ee] text-[#14532d]" : kind === "expense" ? "bg-[#fdecea] text-[#8c1d18]" : "bg-[#e3eeff] text-[#0f2a52]";
  const Icon = kind === "income" ? ArrowDownLeft : kind === "expense" ? ArrowUpRight : Repeat2;
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${cls}`}>
      <Icon className="size-[1.1rem]" aria-hidden />
    </span>
  );
}

/* ---------- accounts ---------- */

export function AccountForm({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const db = useDB()!;
  const [name, setName] = useState(account?.name ?? "");
  const [group, setGroup] = useState<AccountGroup>(account?.group ?? "bank");
  const [opening, setOpening] = useState(account ? String(account.openingBalance) : "0");
  const [active, setActive] = useState(account?.active ?? true);
  const [tried, setTried] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const dup = db.accounts.some((a) => a.id !== account?.id && a.name.toLowerCase() === name.trim().toLowerCase());
  const used = account ? db.txns.some((t) => t.accountId === account.id || t.toAccountId === account.id) || db.paymentModes.some((m) => m.accountId === account.id) : false;
  const err = name.trim().length < 2 ? "Enter a name." : dup ? "An account has this name already." : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={account ? `Edit ${account.name}` : "Add account"}
      footer={
        <>
          {account && !used && (
            <Button variant="danger" className="mr-auto" onClick={() => setAskDelete(true)}>
              <Trash2 className="size-4" aria-hidden /> Delete
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              setTried(true);
              if (err) return;
              const ob = Number(opening.replace(/[^\d-]/g, "")) || 0;
              writeDB((d) => {
                if (account) Object.assign(d.accounts.find((a) => a.id === account.id)!, { name: name.trim(), group, openingBalance: ob, active });
                else d.accounts.push({ id: uid(), name: name.trim(), group, openingBalance: ob, active: true, createdAt: Date.now() });
              });
              toast("Account saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Name" error={tried ? err : null}>
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} placeholder="e.g. HDFC current account" autoFocus />
        </Field>
        <Field label="Type">
          <Segments value={group} onChange={setGroup} options={(Object.keys(ACCOUNT_GROUP_LABEL) as AccountGroup[]).map((g) => ({ value: g, label: ACCOUNT_GROUP_LABEL[g] }))} />
        </Field>
        <Field label="Opening balance (₹)" hint="What was in the account when you started. Later entries add to or take from it.">
          <Input value={opening} onChange={(e) => setOpening(e.target.value.replace(/[^\d-]/g, "").slice(0, 10))} inputMode="numeric" />
        </Field>
        {account && <Toggle checked={active} onChange={setActive} label="Account is in use" hint="Turn off to hide it from new entries. Old entries stay." />}
        {account && used && <p className="rounded-xl bg-paper px-3 py-2 text-xs font-semibold text-slate">It has entries or is linked to a payment mode, so it can&apos;t be deleted. Turn it off instead.</p>}
      </div>
      <ConfirmDialog
        open={askDelete}
        title={`Delete ${account?.name}?`}
        confirmLabel="Yes, delete"
        tone="danger"
        onClose={() => setAskDelete(false)}
        onConfirm={() => {
          writeDB((d) => {
            d.accounts = d.accounts.filter((a) => a.id !== account!.id);
          });
          toast("Account deleted");
          onClose();
        }}
      >
        <p className="text-sm text-slate">It has no entries, so nothing else changes.</p>
      </ConfirmDialog>
    </Modal>
  );
}

/* ---------- categories ---------- */

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const db = useDB()!;
  const [name, setName] = useState({ income: "", expense: "" });
  const used = (id: string) => db.txns.some((t) => t.categoryId === id) || db.recurring.some((r) => r.categoryId === id);
  const add = (kind: "income" | "expense") => {
    const n = name[kind].trim();
    if (n.length < 2) return;
    if (db.moneyCategories.some((c) => c.kind === kind && c.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already there`, "bad");
    writeDB((d) => {
      d.moneyCategories.push({ id: uid(), kind, name: n });
    });
    setName({ ...name, [kind]: "" });
  };
  return (
    <Modal open onClose={onClose} title="Income and expense categories" footer={<Button onClick={onClose}>Done</Button>}>
      <div className="flex flex-col gap-6">
        {(["expense", "income"] as const).map((kind) => (
          <section key={kind}>
            <p className="text-sm font-extrabold">{KIND_LABEL[kind]} categories</p>
            <form
              onSubmit={(e) => { e.preventDefault(); add(kind); }}
              className="mt-2 flex gap-2"
            >
              <Input value={name[kind]} onChange={(e) => setName({ ...name, [kind]: e.target.value.slice(0, 30) })} placeholder={kind === "expense" ? "e.g. Insurance" : "e.g. Commission"} aria-label={`New ${kind} category`} />
              <Button type="submit" disabled={name[kind].trim().length < 2} className="h-12">Add</Button>
            </form>
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
              {db.moneyCategories.filter((c) => c.kind === kind).map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-3 py-1.5">
                  {c.system ? (
                    <span className="flex flex-1 items-center gap-2 py-2 text-sm font-bold">{c.name} <Lock className="size-3.5 text-slate" aria-label="Set by the system" /></span>
                  ) : (
                    <input
                      defaultValue={c.name}
                      aria-label={`Rename ${c.name}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim().slice(0, 30);
                        if (v.length < 2 || v === c.name) return void (e.target.value = c.name);
                        writeDB((d) => {
                          d.moneyCategories.find((x) => x.id === c.id)!.name = v;
                        });
                      }}
                      className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-1 text-sm font-bold outline-none focus:bg-paper"
                    />
                  )}
                  {!c.system && (
                    <button
                      type="button"
                      aria-label={`Delete ${c.name}`}
                      disabled={used(c.id)}
                      title={used(c.id) ? "In use, so it can't be deleted" : "Delete"}
                      onClick={() =>
                        writeDB((d) => {
                          d.moneyCategories = d.moneyCategories.filter((x) => x.id !== c.id);
                          delete d.budgets[c.id];
                        })
                      }
                      className="flex size-8 items-center justify-center rounded-full text-slate hover:bg-paper hover:text-ink disabled:opacity-30"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-xs font-semibold text-slate">Categories in use can&apos;t be deleted. Sales and Sales refunds are set by the system and fill in by themselves.</p>
      </div>
    </Modal>
  );
}

/* ---------- budget amount ---------- */

export function BudgetForm({ id, label, onClose }: { id: string; label: string; onClose: () => void }) {
  const db = useDB()!;
  const [amount, setAmount] = useState(db.budgets[id] ? String(db.budgets[id]) : "");
  return (
    <Modal
      open
      onClose={onClose}
      title={`Monthly budget: ${label}`}
      footer={
        <>
          {db.budgets[id] > 0 && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() => {
                writeDB((d) => {
                  delete d.budgets[id];
                });
                toast("Budget removed");
                onClose();
              }}
            >
              Remove budget
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!(Number(amount) > 0)}
            onClick={() => {
              writeDB((d) => {
                d.budgets[id] = Number(amount);
              });
              toast("Budget saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <Field label="Amount per month (₹)" hint="Applies to every month. Spending is counted from the 1st to the last day of each month.">
        <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" placeholder="0" autoFocus className="text-lg font-extrabold" />
      </Field>
    </Modal>
  );
}
