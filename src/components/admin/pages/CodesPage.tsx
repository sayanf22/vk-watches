"use client";

import { useState } from "react";
import { Copy, Eye, EyeOff, RefreshCw } from "lucide-react";
import { useAction } from "@/lib/admin/api";
import { ACCESS_CODE_MIN, isLive, TYPE_LABEL, useDB } from "@/lib/admin/db";
import { formatPrice } from "@/lib/catalogue";
import type { CustomerType } from "@/lib/types";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Toggle, toast } from "../ui";

const TYPES: CustomerType[] = ["wholesale", "reseller", "regular"];
const PREFIX: Record<CustomerType, string> = { wholesale: "WS", reseller: "RS", regular: "NU" };

function makeCode(t: CustomerType) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint8Array(4));
  return `VK${PREFIX[t]}-${Array.from(r, (b) => abc[b % abc.length]).join("")}`;
}
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);

export function CodesPage() {
  const db = useDB();
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [edit, setEdit] = useState<CustomerType | null>(null);
  if (!db) return null;
  const sample = db.products[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Access codes"
        description="Each customer type has its own code and sees only its own prices. Share a code only with that type of customer."
      />
      <div className="grid gap-4 lg:grid-cols-3">
        {TYPES.map((t) => {
          const code = db.codes[t];
          const online = db.sessions.filter((s) => s.kind === "customer" && s.customerType === t && isLive(s)).length;
          return (
            <Card key={t} className="flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold">{TYPE_LABEL[t]}s</h2>
                <Badge tone={online ? "ok" : "plain"}>{online} online</Badge>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-paper px-4 py-4">
                <span className="font-display text-lg tracking-[0.14em] sm:text-xl">{shown[t] ? code : "••••-••••"}</span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    aria-label={shown[t] ? "Hide code" : "Show code"}
                    onClick={() => setShown({ ...shown, [t]: !shown[t] })}
                    className="flex size-10 items-center justify-center rounded-full hover:bg-line"
                  >
                    {shown[t] ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                  </button>
                  <button
                    type="button"
                    aria-label="Copy code"
                    onClick={() => {
                      navigator.clipboard?.writeText(code);
                      toast("Code copied");
                    }}
                    className="flex size-10 items-center justify-center rounded-full hover:bg-line"
                  >
                    <Copy className="size-5" aria-hidden />
                  </button>
                </span>
              </div>
              {sample && (
                <p className="mt-3 text-sm font-semibold text-slate">
                  Example: {sample.name} shows {formatPrice(sample.prices[t])}
                </p>
              )}
              <Button variant="secondary" className="mt-5" onClick={() => setEdit(t)}>
                <RefreshCw className="size-4" aria-hidden /> Change code
              </Button>
            </Card>
          );
        })}
      </div>
      {edit && <EditCode type={edit} current={db.codes[edit]} others={TYPES.filter((x) => x !== edit).map((x) => db.codes[x])} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditCode({ type, current, others, onClose }: { type: CustomerType; current: string; others: string[]; onClose: () => void }) {
  const [code, setCode] = useState(() => makeCode(type));
  const [logout, setLogout] = useState(false);
  const [run, busy] = useAction();
  const err = code.length < ACCESS_CODE_MIN ? `Use at least ${ACCESS_CODE_MIN} letters or numbers.` : others.includes(code) || code === current ? "This code is already in use." : null;
  const save = async () => {
    if (err || busy) return;
    const r = await run<{ count: number }>("codes.save", { type, code, logoutType: logout });
    if (!r) return;
    toast(r.count ? `Code changed, ${r.count} logged out` : "Code changed");
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`New code for ${TYPE_LABEL[type]}s`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!!err || busy}>{busy ? "Saving…" : "Save code"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="New code" error={err} hint="Type your own or use the one we made for you.">
          <div className="flex gap-2">
            <Input value={code} onChange={(e) => setCode(clean(e.target.value))} className="font-display tracking-[0.12em]" autoCapitalize="characters" />
            <Button variant="secondary" aria-label="Make another code" onClick={() => setCode(makeCode(type))} className="h-12 w-12 px-0">
              <RefreshCw className="size-4" aria-hidden />
            </Button>
          </div>
        </Field>
        <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">
          The old code stops working straight away. People already inside stay until their 2 hours end.
        </p>
        <Toggle checked={logout} onChange={setLogout} label={`Also log out ${TYPE_LABEL[type].toLowerCase()}s who are inside now`} />
      </div>
    </Modal>
  );
}
