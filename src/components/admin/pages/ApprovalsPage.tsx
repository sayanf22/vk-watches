"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import {
  approveRequest,
  CUSTOMER_SESSION_MS,
  SESSION_LENGTHS,
  fmtAgo,
  fmtDateTime,
  fmtLeft,
  REQUEST_WAIT_MS,
  rejectRequest,
  TYPE_LABEL,
  useDB,
  type LoginRequest,
} from "@/lib/admin/db";
import { formatPhone } from "@/lib/settings";
import { Badge, Button, Card, CardHeader, Empty, PageHeader, toast, useNow } from "../ui";

export function ApprovalsPage() {
  const db = useDB();
  const now = useNow();
  if (!db) return null;
  const pending = db.requests.filter((r) => r.status === "pending").sort((a, b) => a.createdAt - b.createdAt);
  const done = db.requests.filter((r) => r.status !== "pending" && r.status !== "cancelled").slice(0, 12);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Approvals"
        description="Everyone who signs in waits here. Check the name and number, then approve. Requests cancel after 2 minutes."
      />

      {pending.length === 0 ? (
        <Card>
          <Empty title="Nobody is waiting">New requests appear here by themselves.</Empty>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {pending.map((r) => (
            <RequestCard key={r.id} r={r} now={now} />
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Recently decided" />
        {done.length === 0 ? (
          <Empty title="Nothing yet" />
        ) : (
          <ul className="divide-y divide-line">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{r.name}</span>
                  <span className="block text-xs font-semibold text-slate">
                    {who(r)} · {fmtDateTime(r.decidedAt ?? r.createdAt)}
                    {r.status === "approved" && r.kind === "customer" && r.durationMs
                      ? ` · ${SESSION_LENGTHS.find((l) => l.ms === r.durationMs)?.label ?? fmtLeft(r.durationMs)}`
                      : ""}
                  </span>
                </span>
                {r.status === "approved" ? (
                  <Badge tone="ok">Approved</Badge>
                ) : r.status === "rejected" ? (
                  <Badge tone="bad">Rejected</Badge>
                ) : (
                  <Badge>Timed out</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function who(r: LoginRequest) {
  if (r.kind === "customer") return `${r.customerType ? TYPE_LABEL[r.customerType] : "Customer"}${r.mobile ? ` · ${formatPhone(r.mobile)}` : ""}`;
  return r.kind === "staff" ? "Staff login" : "Accounts login";
}

function RequestCard({ r, now }: { r: LoginRequest; now: number }) {
  const [length, setLength] = useState(CUSTOMER_SESSION_MS);
  const lengthLabel = SESSION_LENGTHS.find((l) => l.ms === length)?.label ?? "2 h";
  const left = Math.max(0, r.createdAt + REQUEST_WAIT_MS - now);
  const pct = (left / REQUEST_WAIT_MS) * 100;
  return (
    <Card className="animate-rise overflow-hidden">
      <div className="h-1.5 bg-paper">
        <div className="h-full bg-sky transition-[width] duration-1000 ease-linear" style={{ width: `${pct}%` }} />
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold">{r.name}</p>
            {r.mobile && <p className="mt-0.5 text-base font-bold tracking-wide">{formatPhone(r.mobile)}</p>}
          </div>
          {r.kind === "customer" ? (
            <Badge tone={r.customerType === "wholesale" ? "dark" : r.customerType === "reseller" ? "accent" : "plain"}>
              {r.customerType ? TYPE_LABEL[r.customerType] : "Customer"}
            </Badge>
          ) : (
            <Badge tone="warn">{r.kind === "staff" ? "Staff" : "Accounts"}</Badge>
          )}
        </div>
        <p className="mt-3 text-sm font-semibold text-slate">
          Asked {fmtAgo(r.createdAt, now)} · cancels in {Math.floor(left / 60_000)}:{String(Math.floor(left / 1000) % 60).padStart(2, "0")}
        </p>
        {r.kind === "customer" ? (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate">Let them browse for</p>
            <div className="mt-2 grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Session length">
              {SESSION_LENGTHS.map((l) => (
                <button
                  key={l.ms}
                  type="button"
                  role="radio"
                  aria-checked={length === l.ms}
                  onClick={() => setLength(l.ms)}
                  className={`h-10 rounded-xl border text-sm font-bold transition-colors ${
                    length === l.ms ? "border-ink bg-ink text-paper" : "border-line bg-white text-ink hover:border-slate/50"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-paper px-3 py-2 text-xs font-semibold text-slate">Team sign-ins stay on until they log out or you log them out.</p>
        )}
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
          <Button
            size="lg"
            onClick={() => {
              approveRequest(r.id, length);
              toast(r.kind === "customer" ? `${r.name} approved for ${lengthLabel}` : `${r.name} approved`);
            }}
          >
            <Check className="size-5" aria-hidden /> {r.kind === "customer" ? `Approve for ${lengthLabel}` : "Approve"}
          </Button>
          <Button
            size="lg"
            variant="danger"
            onClick={() => {
              rejectRequest(r.id);
              toast(`${r.name} rejected`, "bad");
            }}
          >
            <X className="size-5" aria-hidden /> Reject
          </Button>
        </div>
      </div>
    </Card>
  );
}
