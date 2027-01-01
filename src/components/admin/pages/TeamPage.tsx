"use client";

import { useState } from "react";
import { KeyRound, LogOut, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAction } from "@/lib/admin/api";
import { fmtAgo, isLive, PASSWORD_MIN, useDB, type TeamMember } from "@/lib/admin/db";
import { Badge, Button, Card, ConfirmButton, Empty, Field, Input, Modal, PageHeader, Segments, Toggle, toast } from "../ui";

/** Same rule as the server (src/server/validate.ts login()). */
const LOGIN = /^[a-z0-9][a-z0-9._@+-]{2,63}$/;

const makePassword = () => {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(PASSWORD_MIN)), (b) => abc[b % abc.length]).join("");
};

export function TeamPage() {
  const db = useDB();
  const [editing, setEditing] = useState<TeamMember | "new" | null>(null);
  const [resetFor, setResetFor] = useState<TeamMember | null>(null);
  const [run, busy] = useAction();
  if (!db) return null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Team logins"
        description="Logins for staff and accounts. Staff manage products and stock; accounts record sales and returns. They stay signed in for up to 30 days, until they log out, or until you log them out in Who's online."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden /> Add login
          </Button>
        }
      />
      <Card>
        {db.team.length === 0 ? (
          <Empty title="No team logins yet" />
        ) : (
          <ul className="divide-y divide-line">
            {db.team.map((m) => {
              const online = db.sessions.some((s) => s.memberId === m.id && isLive(s));
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-paper text-base font-extrabold">
                    {m.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold">{m.name}</span>
                      <Badge tone={m.role === "staff" ? "accent" : "warn"}>{m.role === "staff" ? "Staff" : "Accounts"}</Badge>
                      {!m.active ? <Badge tone="bad">Turned off</Badge> : online ? <Badge tone="ok">Online</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold text-slate">
                      Login: {m.login} · {m.lastLoginAt ? `last in ${fmtAgo(m.lastLoginAt)}` : "never signed in"}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {online && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={async () => {
                          if (await run("sessions.endMember", { userId: m.id })) toast(`${m.name} logged out`);
                        }}
                      >
                        <LogOut className="size-4" aria-hidden /> Log out
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setResetFor(m)}>
                      <KeyRound className="size-4" aria-hidden /> New password
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(m)}>
                      <Pencil className="size-4" aria-hidden /> Edit
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && <MemberForm member={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {resetFor && <ResetPassword member={resetFor} onClose={() => setResetFor(null)} />}
    </div>
  );
}

function MemberForm({ member, onClose }: { member: TeamMember | null; onClose: () => void }) {
  const db = useDB();
  const [name, setName] = useState(member?.name ?? "");
  const [login, setLogin] = useState(member?.login ?? "");
  const [role, setRole] = useState<TeamMember["role"]>(member?.role ?? "staff");
  const [password, setPassword] = useState(() => (member ? "" : makePassword()));
  const [active, setActive] = useState(member?.active ?? true);
  const [tried, setTried] = useState(false);
  const [run, busy] = useAction();
  if (!db) return null;

  const taken = db.team.some((t) => t.id !== member?.id && t.login === login);
  const errs = {
    name: name.trim().length < 2 ? "Enter a name." : null,
    login: !LOGIN.test(login)
      ? "3 to 64 small letters, numbers or . _ @ + -, starting with a letter or number. No spaces."
      : taken
        ? "This login ID is taken."
        : null,
    password: !member && password.length < PASSWORD_MIN ? `At least ${PASSWORD_MIN} characters.` : null,
  };
  const ok = !errs.name && !errs.login && !errs.password;

  const save = async () => {
    setTried(true);
    if (!ok || busy) return;
    const r = member
      ? await run("team.update", { id: member.id, name: name.trim(), login, role, active })
      : await run("team.create", { name: name.trim(), login, role, password });
    if (!r) return;
    toast(member ? "Login updated" : `Login made. Share "${login}" and the password with ${name.trim()}.`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={member ? `Edit ${member.name}` : "Add login"}
      footer={
        <>
          {member && (
            <ConfirmButton
              variant="danger"
              className="mr-auto"
              disabled={busy}
              onConfirm={async () => {
                if (!(await run("team.delete", { id: member.id }))) return;
                toast("Login deleted");
                onClose();
              }}
            >
              <Trash2 className="size-4" aria-hidden /> Delete
            </ConfirmButton>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : member ? "Save" : "Add login"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="What can they do?">
          <Segments
            value={role}
            onChange={setRole}
            options={[
              { value: "staff", label: "Staff · products & stock" },
              { value: "accounts", label: "Accounts · sales & returns" },
            ]}
          />
        </Field>
        <Field label="Name" error={tried ? errs.name : null}>
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="e.g. Ravi" />
        </Field>
        <Field label="Email or login ID" error={tried ? errs.login : null} hint="They type this to sign in. An email address works best, e.g. ravi@gmail.com.">
          <Input
            value={login}
            onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, "").slice(0, 64))}
            placeholder="e.g. ravi@gmail.com"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        {!member && (
          <Field label="Password" error={tried ? errs.password : null} hint="Share it with them in person or on WhatsApp.">
            <div className="flex gap-2">
              <Input value={password} onChange={(e) => setPassword(e.target.value.slice(0, 40))} spellCheck={false} />
              <Button variant="secondary" aria-label="Make a new password" className="h-12 w-12 px-0" onClick={() => setPassword(makePassword())}>
                <RefreshCw className="size-4" aria-hidden />
              </Button>
            </div>
          </Field>
        )}
        {member && <Toggle checked={active} onChange={setActive} label="Login is on" hint="Turn off to block this person without deleting them." />}
      </div>
    </Modal>
  );
}

function ResetPassword({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const [password, setPassword] = useState(makePassword);
  const [logout, setLogout] = useState(true);
  const [run, busy] = useAction();
  const err = password.length < PASSWORD_MIN ? `At least ${PASSWORD_MIN} characters.` : null;
  return (
    <Modal
      open
      onClose={onClose}
      title={`New password for ${member.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!!err || busy}
            onClick={async () => {
              if (!(await run("team.password", { id: member.id, password, logout }))) return;
              toast("Password changed");
              onClose();
            }}
          >
            {busy ? "Saving…" : "Save password"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="New password" error={err}>
          <div className="flex gap-2">
            <Input value={password} onChange={(e) => setPassword(e.target.value.slice(0, 40))} spellCheck={false} />
            <Button variant="secondary" aria-label="Make a new password" className="h-12 w-12 px-0" onClick={() => setPassword(makePassword())}>
              <RefreshCw className="size-4" aria-hidden />
            </Button>
          </div>
        </Field>
        <Toggle checked={logout} onChange={setLogout} label="Log them out now" hint="They sign in again with the new password." />
      </div>
    </Modal>
  );
}
