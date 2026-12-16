"use client";

import { useState } from "react";
import { Clock, LogOut } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import {
  endSession,
  endSessions,
  extendSession,
  EXTENSIONS,
  fmtAgo,
  fmtLeft,
  fmtTime,
  isLive,
  ROLE_LABEL,
  TYPE_LABEL,
  useDB,
  type Session,
} from "@/lib/admin/db";
import { formatPhone } from "@/lib/settings";
import { Badge, Button, Card, ConfirmButton, Empty, PageHeader, Segments, toast, useNow } from "../ui";

export function OnlinePage() {
  const db = useDB();
  const me = useAdminSession();
  const now = useNow();
  const [tab, setTab] = useState<"customers" | "team">("customers");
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
            <ConfirmButton
              variant="danger"
              confirmText={`Log out all ${customers.length}?`}
              onConfirm={() => {
                const n = endSessions((s) => s.kind === "customer");
                toast(`${n} customers logged out`);
              }}
            >
              <LogOut className="size-4" aria-hidden /> Log out all customers
            </ConfirmButton>
          ) : null
        }
      />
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
        {s.expiresAt ? (
          <span className={`mt-1 inline-flex items-center gap-1.5 text-sm font-bold ${s.expiresAt - now < 10 * 60_000 ? "text-[#b3261e]" : "text-ink"}`}>
            <Clock className="size-4" aria-hidden /> {fmtLeft(s.expiresAt - now)} left · ends {fmtTime(s.expiresAt)}
          </span>
        ) : (
          <span className="mt-1 block text-sm font-semibold text-slate">No expiry</span>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        {s.expiresAt !== null &&
          EXTENSIONS.map((x) => (
            <Button
              key={x.ms}
              variant="secondary"
              size="sm"
              aria-label={`Give ${s.name} ${x.label.replace("+", "")} more`}
              onClick={() => {
                extendSession(s.id, x.ms);
                toast(`${s.name}: ${x.label.replace("+", "")} added`);
              }}
            >
              {x.label}
            </Button>
          ))}
        {!isMe && (
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              endSession(s.id);
              toast(`${s.name} logged out`);
            }}
          >
            <LogOut className="size-4" aria-hidden /> Log out
          </Button>
        )}
      </span>
    </li>
  );
}
