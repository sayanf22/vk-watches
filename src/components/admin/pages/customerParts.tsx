"use client";

import { useMemo, useState } from "react";
import { Building2, Check, Plus, UserRound, X } from "lucide-react";
import { act, ApiError } from "@/lib/admin/api";
import { findByMobile, isValidMobile } from "@/lib/admin/customers";
import { TYPE_LABEL, useDB, type Customer, type CustomerKind } from "@/lib/admin/db";
import { digits10, formatPhone } from "@/lib/settings";
import type { CustomerType } from "@/lib/types";
import { Badge, Button, Field, Input, Modal, SearchBox, Segments, Textarea, toast } from "../ui";

export const typeTone = (t: CustomerType) => (t === "wholesale" ? "dark" : t === "reseller" ? "accent" : "plain");

export function TypeBadge({ type }: { type: CustomerType }) {
  return <Badge tone={typeTone(type)}>{TYPE_LABEL[type]}</Badge>;
}

/** Add a customer, or edit one. A mobile number that already exists is never saved twice. */
export function CustomerForm({
  customer,
  onClose,
  onSaved,
  defaultName = "",
}: {
  customer: Customer | null;
  onClose: () => void;
  /** Called with the saved customer's id (or the existing customer who already has this number). */
  onSaved?: (id: string) => void;
  defaultName?: string;
}) {
  const db = useDB()!;
  const [kind, setKind] = useState<CustomerKind>(customer?.kind ?? "individual");
  const [name, setName] = useState(customer?.name ?? defaultName);
  const [business, setBusiness] = useState(customer?.businessName ?? "");
  const [mobile, setMobile] = useState(customer?.mobile ?? "");
  const [type, setType] = useState<CustomerType>(customer?.type ?? "regular");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const clash = useMemo(() => {
    const m = digits10(mobile);
    const hit = m.length === 10 ? findByMobile(db, m) : undefined;
    return hit && hit.id !== customer?.id ? hit : undefined;
  }, [db, mobile, customer?.id]);
  const errs = {
    name: name.trim().length < 2 ? "Enter the name." : null,
    business: kind === "business" && business.trim().length < 2 ? "Enter the business name." : null,
    mobile: !isValidMobile(digits10(mobile)) ? "Enter a valid 10-digit mobile number." : clash ? `${clash.name} already has this number.` : null,
  };
  const ok = !errs.name && !errs.business && !errs.mobile;

  const save = async () => {
    setTried(true);
    if (!ok || busy) return;
    const input = {
      name: name.trim(), mobile: digits10(mobile), type, kind,
      businessName: kind === "business" ? business.trim() : "", notes: notes.trim(),
    };
    setBusy(true);
    try {
      const r = customer
        ? await act<{ id: string }>("customer.update", { id: customer.id, ...input })
        : await act<{ id: string }>("customer.add", input);
      toast(customer ? "Customer saved" : `${name.trim()} added`);
      onSaved?.(r.id);
      onClose();
    } catch (e) {
      const existingId = e instanceof ApiError && typeof e.body.existingId === "string" ? e.body.existingId : null;
      // Someone already has this number (added meanwhile): use that customer, as when the number is typed.
      if (existingId && !customer) {
        toast(e instanceof Error ? e.message : "This number is already saved.", "bad");
        onSaved?.(existingId);
        onClose();
        return;
      }
      toast(e instanceof Error ? e.message : "Something went wrong. Please try again.", "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={customer ? `Edit ${customer.name}` : "New customer"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : customer ? "Save" : "Add customer"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segments
          value={kind}
          onChange={setKind}
          options={[
            { value: "individual", label: "Individual" },
            { value: "business", label: "Business (B2B)" },
          ]}
        />
        {kind === "business" && (
          <Field label="Business name" error={tried ? errs.business : null}>
            <Input value={business} onChange={(e) => setBusiness(e.target.value.slice(0, 60))} placeholder="e.g. Mehta Watch House" />
          </Field>
        )}
        <Field label={kind === "business" ? "Contact person" : "Name"} error={tried ? errs.name : null}>
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} autoFocus placeholder="Full name" />
        </Field>
        <Field label="Mobile number" error={tried || clash ? errs.mobile : null} hint="One number is one customer. It is how repeat customers are recognised.">
          <Input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="10-digit number" />
        </Field>
        {clash && !customer && (
          <Button variant="secondary" onClick={() => { onSaved?.(clash.id); onClose(); }}>
            <Check className="size-4" aria-hidden /> Use {clash.name} instead
          </Button>
        )}
        <Field label="Customer type" hint="Decides the price used in sales. You can still change the rate on a sale.">
          <Segments
            value={type}
            onChange={setType}
            options={[
              { value: "wholesale", label: "Wholesaler" },
              { value: "reseller", label: "Reseller" },
              { value: "regular", label: "Normal" },
            ]}
          />
        </Field>
        <Field label="Notes (optional)">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 300))} className="min-h-16" placeholder="e.g. Pays on the 10th, prefers UPI" />
        </Field>
      </div>
    </Modal>
  );
}

/** Pick an existing customer (search by name, business or mobile) or add a new one on the spot. */
export function CustomerPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const db = useDB()!;
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const selected = db.customers.find((c) => c.id === value);

  const lastOrder = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of db.sales) m.set(s.customerId, Math.max(m.get(s.customerId) ?? 0, s.at));
    return m;
  }, [db.sales]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, "");
    return [...db.customers]
      .filter((c) => !s || `${c.name} ${c.businessName}`.toLowerCase().includes(s) || (digits.length >= 3 && c.mobile.includes(digits)))
      .sort((a, b) => (lastOrder.get(b.id) ?? 0) - (lastOrder.get(a.id) ?? 0) || a.name.localeCompare(b.name))
      .slice(0, 30);
  }, [db.customers, q, lastOrder]);

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper/60 p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-ink">
          {selected.kind === "business" ? <Building2 className="size-5" aria-hidden /> : <UserRound className="size-5" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-extrabold">{selected.name}</span>
            <TypeBadge type={selected.type} />
          </span>
          <span className="block truncate text-xs font-semibold text-slate">
            {formatPhone(selected.mobile)}
            {selected.kind === "business" && selected.businessName && selected.businessName !== selected.name ? ` · ${selected.businessName}` : ""}
          </span>
        </span>
        <Button size="sm" variant="secondary" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Find customer by name or mobile" className="flex-1" />
        <Button variant="secondary" onClick={() => setAdding(true)} className="shrink-0">
          <Plus className="size-4" aria-hidden /> New
        </Button>
      </div>
      <ul className="max-h-44 divide-y divide-line overflow-y-auto rounded-2xl border border-line bg-white">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onChange(c.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-paper">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{c.name}</span>
                <span className="block text-xs font-semibold text-slate">{formatPhone(c.mobile)}</span>
              </span>
              <TypeBadge type={c.type} />
            </button>
          </li>
        ))}
        {list.length === 0 && (
          <li className="px-3 py-3 text-sm text-slate">
            No customer matches.{" "}
            <button type="button" className="font-bold text-ink underline" onClick={() => setAdding(true)}>
              Add a new customer
            </button>
          </li>
        )}
      </ul>
      {adding && (
        <CustomerForm
          customer={null}
          defaultName={/\d/.test(q) ? "" : q}
          onClose={() => setAdding(false)}
          onSaved={(id) => onChange(id)}
        />
      )}
    </div>
  );
}

export { X as CloseIcon };
