"use client";

import { useState } from "react";
import { Clock, LogOut } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { act, ApiError } from "@/lib/admin/api";
import {
  EXTENSIONS,
  fmtAgo,
  fmtDateTime,
  fmtLeft,
  fmtTime,
  isLive,
  ROLE_LABEL,
  TYPE_LABEL,
  useDB,
  type Session,
} from "@/lib/admin/db";
import { formatPhone } from "@/lib/settings";
import { Badge, Button, Card, ConfirmDialog, Empty, PageHeader, Segments, toast, useNow } from "../ui";

/** For ConfirmDialog: runs the action, toasts the result, and keeps the dialog open on an error. */
async function confirmAct<T>(type: string, input: Record<string, unknown>, done: (r: T) => string): Promise<boolean> {
  try {
    toast(done(await act<T>(type, input)));
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : "Something went wrong. Please try again.", "bad");
    return false;
  }
}

export function OnlinePage() {
  const db = useDB();
  const me = useAdminSession();
  const now = useNow();
  const [tab, setTab] = useState<"customers" | "team">("customers");
  const [askAll, setAskAll] = useState(false);
  if (!db || !me) return null;
  const live = db.sessions.filter((s) => isLive(s, now));
  const customers = live.filter((s) => s.kind === "customer");
  const team = live.filter((s) => s.kind !== "customer");
  const list = tab === "customers" ? customers : team;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Who's online"
        description="Everyone signed in right now. Add time to a customer's session, or log anyone out straight away."
        actions={
          tab === "customers" && customers.length > 0 ? (
            <Button variant="danger" onClick={() => setAskAll(true)}>
              <LogOut className="size-4" aria-hidden /> Log out all customers
            </Button>
          ) : null
        }
      />
      <ConfirmDialog
        open={askAll}
        title={`Log out all ${customers.length} customers?`}
        confirmLabel="Yes, log out everyone"
        tone="danger"
        onClose={() => setAskAll(false)}
        onConfirm={() =>
          confirmAct("sessions.endAllCustomers", {}, (r: { count: number }) => `${r.count} customers logged out`)
        }
      >
        <p className="text-sm text-slate">Every customer catalogue closes at once. Staff and accounts stay signed in.</p>
      </ConfirmDialog>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: "customers", label: "Customers", count: customers.length },
          { value: "team", label: "Team", count: team.length },
        ]}
      />
      <Card>
        {list.length === 0 ? (
          <Empty title={tab === "customers" ? "No customers online" : "Nobody from the team is online"} />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((s) => (
              <Row key={s.id} s={s} now={now} isMe={s.id === me.sessionId} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Row({ s, now, isMe }: { s: Session; now: number; isMe: boolean }) {
  const [ask, setAsk] = useState<{ kind: "extend"; ms: number; label: string } | { kind: "logout" } | null>(null);
  const longLabel = (ms: number) => (ms < 3_600_000 ? `${ms / 60_000} minutes` : ms === 3_600_000 ? "1 hour" : `${ms / 3_600_000} hours`);
  const newEnd = ask?.kind === "extend" && s.expiresAt ? Math.max(now, s.expiresAt) + ask.ms : 0;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      <span className="size-2.5 shrink-0 rounded-full bg-[#2f9d64]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold">{s.name}</span>
          {s.kind === "customer" ? (
            <Badge tone={s.customerType === "wholesale" ? "dark" : s.customerType === "reseller" ? "accent" : "plain"}>
              {s.customerType ? TYPE_LABEL[s.customerType] : "Customer"}
            </Badge>
          ) : (
            <Badge tone="warn">{ROLE_LABEL[s.kind]}</Badge>
          )}
          {isMe && <Badge tone="ok">You</Badge>}
        </span>
        <span className="mt-0.5 block text-sm font-semibold text-slate">
          {s.mobile ? `${formatPhone(s.mobile)} · ` : ""}Signed in {fmtAgo(s.startedAt, now)}
        </span>
        {s.kind === "customer" && s.expiresAt ? (
          <span className={`mt-1 inline-flex items-center gap-1.5 text-sm font-bold ${s.expiresAt - now < 10 * 60_000 ? "text-[#b3261e]" : "text-ink"}`}>
            <Clock className="size-4" aria-hidden /> {fmtLeft(s.expiresAt - now)} left · ends {fmtTime(s.expiresAt)}
          </span>
        ) : s.expiresAt ? (
          <span className="mt-1 block text-sm font-semibold text-slate">Signed in until {fmtDateTime(s.expiresAt)}</span>
        ) : (
          <span className="mt-1 block text-sm font-semibold text-slate">No expiry</span>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        {s.kind === "customer" &&
          s.expiresAt !== null &&
          EXTENSIONS.map((x) => (
            <Button
              key={x.ms}
              variant="secondary"
              size="sm"
              aria-label={`Give ${s.name} ${longLabel(x.ms)} more`}
              onClick={() => setAsk({ kind: "extend", ms: x.ms, label: longLabel(x.ms) })}
            >
              {x.label}
            </Button>
          ))}
        {!isMe && (
          <Button variant="danger" size="sm" onClick={() => setAsk({ kind: "logout" })}>
            <LogOut className="size-4" aria-hidden /> Log out
          </Button>
        )}
      </span>

      <ConfirmDialog
        open={ask?.kind === "extend"}
        title={ask?.kind === "extend" ? `Give ${s.name} ${ask.label} more?` : ""}
        confirmLabel={ask?.kind === "extend" ? `Yes, add ${ask.label}` : ""}
        onClose={() => setAsk(null)}
        onConfirm={() => {
          if (ask?.kind !== "extend") return;
          const label = ask.label;
          return confirmAct("sessions.extend", { sessionId: s.id, ms: ask.ms }, () => `${s.name}: ${label} added`);
        }}
      >
        {s.expiresAt && ask?.kind === "extend" && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-paper p-3">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate">Ends now at</p>
                <p className="mt-1 text-xl font-extrabold text-slate line-through decoration-2">{fmtTime(s.expiresAt)}</p>
              </div>
              <div className="rounded-2xl bg-[#e6f6ee] p-3">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#14532d]">Will end at</p>
                <p className="mt-1 text-xl font-extrabold text-[#14532d]">{fmtTime(newEnd)}</p>
              </div>
            </div>
            <p className="text-sm text-slate">Their timer updates straight away. They don&apos;t need to sign in again.</p>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={ask?.kind === "logout"}
        title={`Log out ${s.name}?`}
        confirmLabel="Yes, log out"
        tone="danger"
        onClose={() => setAsk(null)}
        onConfirm={() => confirmAct("sessions.end", { sessionId: s.id }, () => `${s.name} logged out`)}
      >
        <p className="text-sm text-slate">
          {s.kind === "customer"
            ? "Their catalogue closes at once. To come back they enter the access code again."
            : "Their panel closes at once. They can sign in again with their password."}
        </p>
      </ConfirmDialog>
    </li>
  );
}
