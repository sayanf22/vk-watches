"use client";

import { useMemo, useState } from "react";
import { fmtDateTime, isLive, ROLE_LABEL, TYPE_LABEL, useDB, type Session } from "@/lib/admin/db";
import { formatPhone } from "@/lib/settings";
import { Badge, Card, Empty, PageHeader, SearchBox, Segments, TableWrap, tdCls, thCls, useNow } from "../ui";

type Filter = "all" | "customer" | "team";

export function HistoryPage() {
  const db = useDB();
  const now = useNow(10_000);
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("all");

  const rows = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    return [...db.sessions]
      .filter((x) => (f === "all" ? true : f === "customer" ? x.kind === "customer" : x.kind !== "customer"))
      .filter((x) => !s || `${x.name} ${x.mobile ?? ""}`.toLowerCase().includes(s))
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 200);
  }, [db, q, f]);

  if (!db) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Login history" description="Every sign-in with its login and logout time." />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox value={q} onChange={setQ} placeholder="Search name or mobile" className="sm:max-w-sm sm:flex-1" />
        <Segments
          value={f}
          onChange={setF}
          options={[
            { value: "all", label: "All" },
            { value: "customer", label: "Customers" },
            { value: "team", label: "Team" },
          ]}
        />
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No sign-ins found" />
        ) : (
          <TableWrap>
            <table className="w-full min-w-[44rem]">
              <thead className="border-b border-line bg-paper/60">
                <tr>
                  <th className={thCls}>Name</th>
                  <th className={thCls}>Type</th>
                  <th className={thCls}>Logged in</th>
                  <th className={thCls}>Logged out</th>
                  <th className={thCls}>How it ended</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className={tdCls}>
                      <span className="block font-bold">{s.name}</span>
                      {s.mobile && <span className="block text-xs font-semibold text-slate">{formatPhone(s.mobile)}</span>}
                    </td>
                    <td className={tdCls}>{s.kind === "customer" ? (s.customerType ? TYPE_LABEL[s.customerType] : "Customer") : ROLE_LABEL[s.kind]}</td>
                    <td className={`${tdCls} whitespace-nowrap`}>{fmtDateTime(s.startedAt)}</td>
                    <td className={`${tdCls} whitespace-nowrap`}>{s.endedAt ? fmtDateTime(s.endedAt) : "-"}</td>
                    <td className={tdCls}>
                      <Ended s={s} now={now} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}

function Ended({ s, now }: { s: Session; now: number }) {
  if (isLive(s, now)) return <Badge tone="ok">Online now</Badge>;
  if (s.endReason === "admin") return <Badge tone="bad">Logged out by admin</Badge>;
  if (s.endReason === "logout") return <Badge>Logged out</Badge>;
  return <Badge>2 hours ended</Badge>;
}
