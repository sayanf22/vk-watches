"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleHelp, Eye, LogOut, Menu, X } from "lucide-react";
import { signOut, useAdminSession, type AdminSession } from "@/lib/admin/auth";
import { housekeep, ROLE_LABEL, useDB } from "@/lib/admin/db";
import { Wordmark } from "@/components/brand/Logo";
import { ADMIN_BASE, canOpen, navFor, type NavItem } from "./nav";
import { Guide, useGuideAutoOpen } from "./Guide";
import { OPEN_GUIDE_EVENT } from "./Guide";
import { Toaster } from "./ui";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const session = useAdminSession();

  useEffect(() => {
    if (session === null) router.replace(ADMIN_BASE);
  }, [session, router]);

  // Expire 2-minute requests and 2-hour customer sessions while the panel is open.
  useEffect(() => {
    housekeep();
    const id = setInterval(housekeep, 1000);
    return () => clearInterval(id);
  }, []);

  if (!session) return <div className="min-h-dvh bg-paper" />;
  return (
    <Panel session={session} path={path}>
      {canOpen(session.role, path) ? children : <NoAccess />}
    </Panel>
  );
}

function Panel({ session, path, children }: { session: AdminSession; path: string; children: React.ReactNode }) {
  const db = useDB();
  const pending = db?.requests.filter((r) => r.status === "pending").length ?? 0;
  const items = navFor(session.role);
  const [guideOpen, setGuideOpen] = useGuideAutoOpen(session.role);
  const drawer = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const open = () => setGuideOpen(true);
    window.addEventListener(OPEN_GUIDE_EVENT, open);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, open);
  }, [setGuideOpen]);

  useEffect(() => {
    drawer.current?.close();
  }, [path]);

  const current = items.find((n) => path === n.href || path.startsWith(`${n.href}/`));

  return (
    <div className="min-h-dvh bg-paper text-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17.5rem] flex-col bg-ink text-paper lg:flex">
        <SideContent session={session} items={items} path={path} pending={pending} onGuide={() => setGuideOpen(true)} />
      </aside>

      {/* Phone / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 bg-ink px-4 text-paper lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => {
            drawer.current?.showModal();
            setMenuOpen(true);
          }}
          className="relative flex size-11 items-center justify-center rounded-full bg-ink-3"
        >
          <Menu className="size-5" aria-hidden />
          {pending > 0 && session.role === "super" && (
            <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-sky text-[0.7rem] font-extrabold text-ink">
              {pending}
            </span>
          )}
        </button>
        <span className="min-w-0 truncate text-base font-extrabold">{current?.label ?? "VK Watches"}</span>
        <button
          type="button"
          aria-label="How to use"
          onClick={() => setGuideOpen(true)}
          className="flex size-11 items-center justify-center rounded-full bg-ink-3"
        >
          <CircleHelp className="size-5" aria-hidden />
        </button>
      </header>

      <dialog
        ref={drawer}
        onClose={() => setMenuOpen(false)}
        onClick={(e) => e.target === drawer.current && drawer.current?.close()}
        aria-label="Menu"
        className="drawer-dialog m-0 h-dvh max-h-none w-[min(20rem,86vw)] max-w-none bg-ink p-0 text-paper backdrop:bg-ink/60"
      >
        <div className="flex h-full flex-col">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => drawer.current?.close()}
            className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-ink-3"
          >
            <X className="size-5" aria-hidden />
          </button>
          <SideContent
            session={session}
            items={items}
            path={path}
            pending={pending}
            onGuide={() => {
              drawer.current?.close();
              setGuideOpen(true);
            }}
          />
        </div>
      </dialog>

      <main className="lg:pl-[17.5rem]">
        <div className="mx-auto w-full max-w-[96rem] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pt-10">{children}</div>
      </main>

      <Guide role={session.role} open={guideOpen} onClose={() => setGuideOpen(false)} />
      <Toaster />
    </div>
  );
}

function SideContent({
  session,
  items,
  path,
  pending,
  onGuide,
}: {
  session: AdminSession;
  items: NavItem[];
  path: string;
  pending: number;
  onGuide: () => void;
}) {
  const groups = session.role === "super" ? (["Control", "Products & stock", "Sales"] as const) : null;
  const link = (n: NavItem) => {
    const active = path === n.href || path.startsWith(`${n.href}/`);
    const Icon = n.icon;
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          prefetch={false}
          aria-current={active ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[0.95rem] font-semibold transition-colors ${
            active ? "bg-paper text-ink" : "text-paper hover:bg-ink-3"
          }`}
        >
          <Icon className="size-[1.15rem] shrink-0" aria-hidden />
          <span className="flex-1">{n.label}</span>
          {n.label === "Approvals" && pending > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-sky px-1.5 text-xs font-extrabold text-ink">
              {pending}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      <div className="px-6 pb-3 pt-5">
        <Wordmark className="w-36" />
        <div className="mt-4 rounded-2xl bg-ink-2 px-3.5 py-3">
          <p className="truncate text-sm font-bold text-paper">{session.name}</p>
          <p className="mt-0.5 text-xs font-bold uppercase tracking-[0.12em] text-sky">{ROLE_LABEL[session.role]}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Panel">
        {groups ? (
          groups.map((g) => (
            <div key={g} className="mt-2 first:mt-0">
              <p className="px-3 pb-1 pt-1.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-slate">{g}</p>
              <ul className="flex flex-col gap-0.5">{items.filter((n) => n.group === g).map(link)}</ul>
            </div>
          ))
        ) : (
          <ul className="flex flex-col gap-0.5">{items.map(link)}</ul>
        )}
      </nav>
      <div className="flex flex-col gap-0.5 border-t border-line-dark p-3">
        <Link
          href="/catalogue"
          prefetch={false}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.95rem] font-semibold text-paper hover:bg-ink-3"
        >
          <Eye className="size-[1.15rem]" aria-hidden /> Preview catalogue
        </Link>
        <button
          type="button"
          onClick={onGuide}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.95rem] font-semibold text-paper hover:bg-ink-3"
        >
          <CircleHelp className="size-[1.15rem]" aria-hidden /> How to use
        </button>
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.95rem] font-semibold text-paper hover:bg-ink-3"
        >
          <LogOut className="size-[1.15rem]" aria-hidden /> Log out
        </button>
      </div>
    </>
  );
}

function NoAccess() {
  return (
    <div className="rounded-[1.5rem] border border-line bg-white px-6 py-16 text-center">
      <p className="text-lg font-extrabold">This page isn&apos;t part of your panel</p>
      <p className="mt-1 text-sm text-slate">Ask the Super Admin if you need access.</p>
      <Link href={`${ADMIN_BASE}/home`} className="mt-5 inline-flex rounded-full bg-ink px-5 py-3 text-sm font-bold text-paper">
        Go to Home
      </Link>
    </div>
  );
}
