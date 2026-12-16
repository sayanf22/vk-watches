"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import {
  cancelSignInRequest,
  checkSignInRequest,
  signIn,
  useAdminSession,
} from "@/lib/admin/auth";
import { REQUEST_WAIT_MS } from "@/lib/admin/db";
import { Wordmark } from "@/components/brand/Logo";
import { ADMIN_BASE } from "./nav";
import { useNow } from "./ui";

/** Demo only: shown until the backend is connected. */
const DEMO = [
  { role: "Super Admin", id: "vkwatches8@gmail.com", pw: "demo1234", note: "Goes straight in" },
  { role: "Staff", id: "staff", pw: "demo1234", note: "Needs Super Admin approval" },
  { role: "Accounts", id: "accounts", pw: "demo1234", note: "Needs Super Admin approval" },
];

export function AdminLogin() {
  const router = useRouter();
  const session = useAdminSession();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<{ id: string; since: number } | null>(null);
  const [outcome, setOutcome] = useState<"rejected" | "expired" | null>(null);

  useEffect(() => {
    if (session) router.replace(`${ADMIN_BASE}/home`);
  }, [session, router]);

  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      const s = checkSignInRequest(waiting.id);
      if (s === "rejected" || s === "expired") {
        setOutcome(s);
        setWaiting(null);
      } else if (s === "cancelled") setWaiting(null);
    }, 1000);
    return () => clearInterval(t);
  }, [waiting]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setOutcome(null);
    if (!id.trim() || !pw) {
      setError("Enter your login ID and password.");
      return;
    }
    const r = signIn(id, pw);
    if (r.ok) return;
    if ("waiting" in r) {
      setError(null);
      setWaiting({ id: r.waiting, since: Date.now() });
    } else setError(r.error);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-paper">
      <header className="shell flex items-center justify-between pt-6 sm:pt-8">
        <Wordmark className="w-40 sm:w-48" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-mist">
          Admin
        </span>
      </header>

      <main className="shell grid flex-1 items-center gap-8 py-10 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-16">
        <div className="w-full rounded-[1.75rem] border border-line-dark bg-ink-2 p-6 sm:p-9">
          {waiting ? (
            <Waiting since={waiting.since} onCancel={() => { cancelSignInRequest(); setWaiting(null); }} />
          ) : (
            <form onSubmit={submit} noValidate className="animate-rise">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-ink-3 text-sky">
                <LockKeyhole className="size-5" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">Sign in</h1>
              <p className="mt-2 text-mist">For VK Watches Super Admin, staff and accounts.</p>

              {outcome && (
                <p className="mt-5 rounded-2xl border border-line-dark bg-ink px-4 py-3 text-sm font-semibold">
                  {outcome === "rejected" ? "The Super Admin didn't approve this sign-in." : "Nobody approved it in 2 minutes. Try again."}
                </p>
              )}

              <label htmlFor="admin-id" className="mt-7 block text-sm font-semibold text-mist">
                Email or login ID
              </label>
              <input
                id="admin-id"
                value={id}
                onChange={(e) => { setId(e.target.value); setError(null); }}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                className="mt-2 h-14 w-full rounded-2xl border border-line-dark bg-ink px-5 text-lg text-paper placeholder:text-slate focus:border-sky focus:outline-none"
                placeholder="you@example.com or login ID"
              />
              <label htmlFor="admin-pw" className="mt-5 block text-sm font-semibold text-mist">
                Password
              </label>
              <div className="mt-2 flex h-14 items-center rounded-2xl border border-line-dark bg-ink focus-within:border-sky">
                <input
                  id="admin-pw"
                  type={show ? "text" : "password"}
                  value={pw}
                  onChange={(e) => { setPw(e.target.value); setError(null); }}
                  autoComplete="current-password"
                  className="h-full w-full bg-transparent px-5 text-lg text-paper placeholder:text-slate focus:outline-none"
                  placeholder="Password"
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="mr-2 flex size-10 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
                >
                  {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                </button>
              </div>
              <p role={error ? "alert" : undefined} className="mt-3 min-h-6 text-sm font-semibold text-danger">
                {error}
              </p>
              <button
                type="submit"
                className="mt-2 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-paper text-base font-bold text-ink hover:bg-white"
              >
                Sign in <ArrowRight className="size-5" aria-hidden />
              </button>
              <p className="mt-4 text-center text-sm text-slate">Forgot your password? Ask the Super Admin to reset it.</p>
            </form>
          )}
        </div>

        <aside className="w-full rounded-[1.75rem] border border-dashed border-sky/50 p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky">Demo logins · removed before launch</p>
          <p className="mt-2 text-sm text-mist">Tap one to fill the form. Staff and Accounts wait for approval: open this page in a second tab, sign in as Super Admin and approve them.</p>
          <ul className="mt-5 flex flex-col gap-2.5">
            {DEMO.map((d) => (
              <li key={d.role}>
                <button
                  type="button"
                  onClick={() => { setId(d.id); setPw(d.pw); setError(null); setWaiting(null); }}
                  className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-line-dark bg-ink-2 px-5 py-4 text-left transition-colors hover:border-mist/40"
                >
                  <span>
                    <span className="block text-base font-bold text-paper">{d.role}</span>
                    <span className="block text-xs font-semibold text-slate">{d.note}</span>
                  </span>
                  <span className="text-right text-sm">
                    <span className="block font-semibold text-paper">{d.id}</span>
                    <span className="block text-mist">{d.pw}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}

function Waiting({ since, onCancel }: { since: number; onCancel: () => void }) {
  const now = useNow();
  const left = Math.max(0, Math.ceil((since + REQUEST_WAIT_MS - now) / 1000));
  return (
    <div className="animate-rise py-2 text-center">
      <div className="relative mx-auto size-20">
        <span className="animate-pulse-ring absolute inset-0 rounded-full border border-sky/60" />
        <span className="absolute inset-3 flex items-center justify-center rounded-full bg-ink-3 text-sky">
          <LockKeyhole className="size-6" aria-hidden />
        </span>
      </div>
      <h1 className="mt-6 text-2xl font-bold">Waiting for approval</h1>
      <p className="mx-auto mt-2 max-w-xs text-mist">The Super Admin needs to approve this sign-in. Keep this page open.</p>
      <p className="mt-5 text-sm font-semibold text-slate">
        Cancels in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-mist hover:text-paper"
      >
        <X className="size-4" aria-hidden /> Cancel
      </button>
    </div>
  );
}

