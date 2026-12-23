"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleHelp, Eye, KeyRound, LogOut, Menu, MoreHorizontal, X } from "lucide-react";
import { signOut, useAdminSession, type AdminSession } from "@/lib/admin/auth";
import { resetStore, retrySync, ROLE_LABEL, startSync, useDB, useSyncStatus } from "@/lib/admin/db";
import { Wordmark } from "@/components/brand/Logo";
import { ADMIN_BASE, BOTTOM, canOpen, NAV, NAV_GROUPS, navFor, type NavItem } from "./nav";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { Guide, OPEN_GUIDE_EVENT, useGuideAutoOpen } from "./Guide";
import { PanelLoadError, PanelLoading, ShellLoading } from "./PanelLoading";
import { Toaster } from "./ui";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const session = useAdminSession();

  useEffect(() => {
    if (session !== null) return;
    resetStore();
    router.replace(ADMIN_BASE);
  }, [session, router]);

  // Keep the panel data in sync with D1 while this login is signed in.
  const sessionId = session?.sessionId;
  useEffect(() => {
    if (!sessionId) return;
    return startSync(sessionId);
  }, [sessionId]);

  const db = useDB();
  const status = useSyncStatus();
  if (!session) return <ShellLoading />;
  return (
    <Panel session={session} path={path}>
      {!canOpen(session.role, path) ? (
        <NoAccess />
      ) : db ? (
        children
      ) : status === "error" ? (
        <PanelLoadError onRetry={() => void retrySync()} />
      ) : (
        <PanelLoading />
      )}
    </Panel>
  );
}

function Panel({ session, path, children }: { session: AdminSession; path: string; children: React.ReactNode }) {
  const items = navFor(session.role);
  const [guideOpen, setGuideOpen] = useGuideAutoOpen(session.role);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const open = () => setGuideOpen(true);
    window.addEventListener(OPEN_GUIDE_EVENT, open);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, open);
  }, [setGuideOpen]);

  useEffect(() => {
    drawer.current?.close();
  }, [path]);

  const current = items.find((n) => path === n.href || path.startsWith(`${n.href}/`));
  const bottom = BOTTOM[session.role].map((k) => NAV.find((n) => n.href === `${ADMIN_BASE}/${k}`)!).filter((n) => n && n.roles.includes(session.role));
  const inBottom = bottom.some((n) => path === n.href || path.startsWith(`${n.href}/`));

  return (
    <div className="min-h-dvh bg-paper text-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17.5rem] flex-col bg-ink text-paper lg:flex">
        <SideContent session={session} items={items} path={path} onGuide={() => setGuideOpen(true)} onPassword={() => setPasswordOpen(true)} />
      </aside>

      {/* Phone / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 bg-ink px-3 text-paper lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => drawer.current?.showModal()}
          className="flex size-9 items-center justify-center rounded-full bg-ink-3"
        >
          <Menu className="size-[1.1rem]" aria-hidden />
        </button>
        <span className="min-w-0 truncate text-[0.95rem] font-extrabold">{current?.label ?? "VK Watches"}</span>
        <button type="button" aria-label="How to use" onClick={() => setGuideOpen(true)} className="flex size-9 items-center justify-center rounded-full bg-ink-3">
          <CircleHelp className="size-[1.1rem]" aria-hidden />
        </button>
      </header>

      <dialog
        ref={drawer}
        onClick={(e) => e.target === drawer.current && drawer.current?.close()}
        aria-label="Menu"
        className="drawer-dialog m-0 h-dvh max-h-none w-[min(19rem,86vw)] max-w-none bg-ink p-0 text-paper backdrop:bg-ink/60"
      >
        <div className="flex h-full flex-col">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => drawer.current?.close()}
            className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-ink-3"
          >
            <X className="size-[1.1rem]" aria-hidden />
          </button>
          <SideContent
            session={session}
            items={items}
            path={path}
            onGuide={() => {
              drawer.current?.close();
              setGuideOpen(true);
            }}
            onPassword={() => {
              drawer.current?.close();
              setPasswordOpen(true);
            }}
          />
        </div>
      </dialog>

      <main className="lg:pl-[17.5rem]">
        <div className="mx-auto w-full max-w-[96rem] px-3 pb-24 pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:pb-16 lg:pt-10">{children}</div>
      </main>

      {/* Phone bottom bar */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line-dark bg-ink pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto flex max-w-xl items-stretch justify-around px-1">
          {bottom.map((n) => {
            const active = path === n.href || path.startsWith(`${n.href}/`);
            return (
              <li key={n.href} className="flex-1">
                <Link
                  href={n.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[0.68rem] font-bold transition-colors ${active ? "text-paper" : "text-slate"}`}
                >
                  <span className={`flex h-6 w-11 items-center justify-center rounded-full transition-colors ${active ? "bg-ink-3" : ""}`}>
                    <n.icon className="size-[1.1rem]" aria-hidden />
                  </span>
                  {n.short}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => drawer.current?.showModal()}
              className={`flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[0.68rem] font-bold ${!inBottom ? "text-paper" : "text-slate"}`}
            >
              <span className={`flex h-6 w-11 items-center justify-center rounded-full ${!inBottom ? "bg-ink-3" : ""}`}>
                <MoreHorizontal className="size-[1.1rem]" aria-hidden />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>

      <Guide role={session.role} open={guideOpen} onClose={() => setGuideOpen(false)} />
      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <Toaster />
    </div>
  );
}

function SideContent({
  session,
  items,
  path,
  onGuide,
  onPassword,
}: {
  session: AdminSession;
  items: NavItem[];
  path: string;
  onGuide: () => void;
  onPassword: () => void;
}) {
  const link = (n: NavItem) => {
    const active = path === n.href || path.startsWith(`${n.href}/`);
    const Icon = n.icon;
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          prefetch={false}
          aria-current={active ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[0.92rem] font-semibold transition-colors ${active ? "bg-paper text-ink" : "text-paper hover:bg-ink-3"}`}
        >
          <Icon className="size-[1.1rem] shrink-0" aria-hidden />
          <span className="flex-1">{n.label}</span>
        </Link>
      </li>
    );
  };
  const groups = NAV_GROUPS.filter((g) => items.some((n) => n.group === g));

  return (
    <>
      <div className="px-5 pb-3 pt-5">
        <Wordmark className="w-32" />
        <div className="mt-4 rounded-2xl bg-ink-2 px-3.5 py-3">
          <p className="truncate text-sm font-bold text-paper">{session.name}</p>
          <p className="mt-0.5 text-xs font-bold uppercase tracking-[0.12em] text-sky">{ROLE_LABEL[session.role]}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Panel">
        {groups.map((g) => (
          <div key={g} className="mt-2 first:mt-0">
            <p className="px-3 pb-1 pt-1.5 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-slate">{g}</p>
            <ul className="flex flex-col gap-0.5">{items.filter((n) => n.group === g).map(link)}</ul>
          </div>
        ))}
      </nav>
      <div className="flex flex-col gap-0.5 border-t border-line-dark p-3">
        <Link href="/catalogue" prefetch={false} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.92rem] font-semibold text-paper hover:bg-ink-3">
          <Eye className="size-[1.1rem]" aria-hidden /> Preview catalogue
        </Link>
        <button type="button" onClick={onGuide} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.92rem] font-semibold text-paper hover:bg-ink-3">
          <CircleHelp className="size-[1.1rem]" aria-hidden /> How to use
        </button>
        <button type="button" onClick={onPassword} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.92rem] font-semibold text-paper hover:bg-ink-3">
          <KeyRound className="size-[1.1rem]" aria-hidden /> Change password
        </button>
        <button type="button" onClick={() => void signOut()} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[0.92rem] font-semibold text-paper hover:bg-ink-3">
          <LogOut className="size-[1.1rem]" aria-hidden /> Log out
        </button>
      </div>
    </>
  );
}

function NoAccess() {
  return (
    <div className="rounded-[1.5rem] border border-line bg-white px-6 py-14 text-center">
      <p className="text-lg font-extrabold">This page isn&apos;t part of your panel</p>
      <p className="mt-1 text-sm text-slate">Ask the Super Admin if you need access.</p>
      <Link href={`${ADMIN_BASE}/home`} className="mt-5 inline-flex rounded-full bg-ink px-5 py-3 text-sm font-bold text-paper">
        Go to Home
      </Link>
    </div>
  );
}
