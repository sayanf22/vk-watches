"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { signIn, useAdminSession } from "@/lib/admin/auth";
import { Wordmark } from "@/components/brand/Logo";
import { ADMIN_BASE } from "./nav";

export function AdminLogin() {
  const router = useRouter();
  const session = useAdminSession();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session) router.replace(`${ADMIN_BASE}/home`);
  }, [session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!id.trim() || !pw) return setError("Enter your login ID and password.");
    setBusy(true);
    setError(null);
    const r = await signIn(id, pw);
    setBusy(false);
    if (!r.ok) setError(r.error);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-paper">
      <header className="shell flex items-center justify-between pt-5 sm:pt-8">
        <Wordmark className="w-36 sm:w-48" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3 py-1.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-mist">Admin</span>
      </header>

      <main className="shell flex flex-1 items-center justify-center py-6 sm:py-10">
        <div className="w-full max-w-[30rem] rounded-[1.5rem] border border-line-dark bg-ink-2 p-5 sm:rounded-[1.75rem] sm:p-9">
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
              disabled={busy}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-paper text-base font-bold text-ink hover:bg-white disabled:cursor-wait disabled:bg-mist sm:h-14"
            >
              {busy ? (
                <span aria-label="Signing in" className="size-5 animate-spin rounded-full border-2 border-ink/25 border-t-ink" />
              ) : (
                <>
                  Sign in <ArrowRight className="size-5" aria-hidden />
                </>
              )}
            </button>
            <p className="mt-3 text-center text-sm text-slate">Forgot your password? Ask the Super Admin to reset it.</p>
          </form>
        </div>
      </main>
    </div>
  );
}
