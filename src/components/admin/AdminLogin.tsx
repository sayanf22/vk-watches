"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { signIn, useAdminSession } from "@/lib/admin/auth";
import { Wordmark } from "@/components/brand/Logo";
import { ADMIN_BASE } from "./nav";

/** Demo only: shown until the backend is connected. */
const DEMO = [
  { role: "Super Admin", id: "vkwatches8@gmail.com", pw: "demo1234", note: "Everything, including team and codes" },
  { role: "Staff", id: "staff", pw: "demo1234", note: "Products, stock, warehouses" },
  { role: "Accounts", id: "accounts", pw: "demo1234", note: "Sales, returns, money manager" },
];

export function AdminLogin() {
  const router = useRouter();
  const session = useAdminSession();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) router.replace(`${ADMIN_BASE}/home`);
  }, [session, router]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!id.trim() || !pw) return setError("Enter your login ID and password.");
    const r = signIn(id, pw);
    if (!r.ok) setError(r.error);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-paper">
      <header className="shell flex items-center justify-between pt-5 sm:pt-8">
        <Wordmark className="w-36 sm:w-48" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3 py-1.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-mist">Admin</span>
      </header>

      <main className="shell grid flex-1 items-center gap-6 py-6 sm:py-10 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-16">
        <div className="w-full rounded-[1.5rem] border border-line-dark bg-ink-2 p-5 sm:rounded-[1.75rem] sm:p-9">
          <form onSubmit={submit} noValidate className="animate-rise">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-ink-3 text-sky sm:size-11">
              <LockKeyhole className="size-5" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold tracking-tight sm:text-3xl">Sign in</h1>
            <p className="mt-1.5 text-sm text-mist sm:text-base">For VK Watches Super Admin, staff and accounts.</p>

            <label htmlFor="admin-id" className="mt-5 block text-sm font-semibold text-mist">Email or login ID</label>
            <input
              id="admin-id"
              value={id}
              onChange={(e) => { setId(e.target.value); setError(null); }}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              className="mt-2 h-12 w-full rounded-2xl border border-line-dark bg-ink px-4 text-base text-paper placeholder:text-slate focus:border-sky focus:outline-none sm:h-14 sm:px-5 sm:text-lg"
              placeholder="you@example.com or login ID"
            />
            <label htmlFor="admin-pw" className="mt-4 block text-sm font-semibold text-mist">Password</label>
            <div className="mt-2 flex h-12 items-center rounded-2xl border border-line-dark bg-ink focus-within:border-sky sm:h-14">
              <input
                id="admin-pw"
                type={show ? "text" : "password"}
                value={pw}
                onChange={(e) => { setPw(e.target.value); setError(null); }}
                autoComplete="current-password"
                className="h-full w-full bg-transparent px-4 text-base text-paper placeholder:text-slate focus:outline-none sm:px-5 sm:text-lg"
                placeholder="Password"
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? "Hide password" : "Show password"}
                className="mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
              >
                {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
              </button>
            </div>
            <p role={error ? "alert" : undefined} className="mt-2.5 min-h-5 text-sm font-semibold text-danger">{error}</p>
            <button
              type="submit"
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-paper text-base font-bold text-ink hover:bg-white sm:h-14"
            >
              Sign in <ArrowRight className="size-5" aria-hidden />
            </button>
            <p className="mt-3 text-center text-sm text-slate">Forgot your password? Ask the Super Admin to reset it.</p>
          </form>
        </div>

        <aside className="w-full rounded-[1.5rem] border border-dashed border-sky/50 p-4 sm:rounded-[1.75rem] sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky">Demo logins · removed before launch</p>
          <p className="mt-2 text-sm text-mist">Tap one to fill the form.</p>
          <ul className="mt-4 flex flex-col gap-2">
            {DEMO.map((d) => (
              <li key={d.role}>
                <button
                  type="button"
                  onClick={() => { setId(d.id); setPw(d.pw); setError(null); }}
                  className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-line-dark bg-ink-2 px-4 py-3 text-left transition-colors hover:border-mist/40"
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
