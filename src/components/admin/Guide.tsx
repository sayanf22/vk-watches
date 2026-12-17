"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { Role } from "@/lib/admin/db";
import { DemoPlayer } from "@/components/demo/DemoPlayer";
import { demoFor } from "@/components/demo/scripts";
import { HELP, HELP_ORDER } from "./help";

/**
 * "How to use": video-style chapters, one per page of this role's panel, each
 * playing on a small copy of the real screen. Opens once per role on first
 * sign-in, can be skipped, and replays from "How to use" or the Help page.
 */

export const OPEN_GUIDE_EVENT = "vk:guide:open";
const seenKey = (role: Role) => `vk.guide.seen.${role}`;
const GUIDE_EVT = "vk:guide";

export function useGuideAutoOpen(role: Role): [boolean, (v: boolean) => void] {
  const seen = useSyncExternalStore(
    (cb) => {
      window.addEventListener(GUIDE_EVT, cb);
      return () => window.removeEventListener(GUIDE_EVT, cb);
    },
    () => localStorage.getItem(seenKey(role)) === "1",
    () => true,
  );
  const [manual, setManual] = useState(false);
  const open = manual || !seen;
  const set = (v: boolean) => {
    if (!v) {
      localStorage.setItem(seenKey(role), "1");
      window.dispatchEvent(new Event(GUIDE_EVT));
    }
    setManual(v);
  };
  return [open, set];
}

export function Guide({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const chapters = HELP_ORDER[role].filter((k) => demoFor(k, role));
  const [i, setI] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setI(0);
  }

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const slug = chapters[i];
  const last = i === chapters.length - 1;
  const demo = demoFor(slug, role)!;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="How to use"
      className="admin-dialog m-0 mt-auto max-h-[96dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] bg-ink p-0 text-paper backdrop:bg-ink/70 sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:rounded-[1.75rem]"
    >
      {open && (
        <div className="flex max-h-[96dvh] flex-col">
          <div className="flex items-center justify-between gap-3 px-5 pt-5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky">
                How to use · {i + 1} of {chapters.length}
              </p>
              <h2 className="mt-0.5 truncate text-xl font-extrabold">{HELP[slug].title}</h2>
            </div>
            <button type="button" onClick={onClose} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-bold text-mist hover:bg-ink-3 hover:text-paper">
              Skip guide
            </button>
          </div>

          <div className="mt-3 overflow-x-auto px-5 [scrollbar-width:none]">
            <ol className="flex w-max gap-1.5" aria-label="Chapters">
              {chapters.map((k, n) => (
                <li key={k}>
                  <button
                    type="button"
                    aria-current={n === i ? "step" : undefined}
                    onClick={() => setI(n)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      n === i ? "bg-paper text-ink" : n < i ? "bg-ink-3 text-paper" : "bg-ink-2 text-mist hover:text-paper"
                    }`}
                  >
                    {n < i && <Check className="size-3" aria-hidden />}
                    {HELP[k].title}
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <div className="overflow-y-auto px-5 pt-4">
            <DemoPlayer key={`${role}-${slug}`} demo={{ ...demo, theme: "customer" }} autoplay onEnded={() => !last && setTimeout(() => setI((x) => Math.min(x + 1, chapters.length - 1)), 900)} />
            <p className="mt-3 text-sm text-mist">{HELP[slug].summary}</p>
          </div>

          <div className="flex items-center justify-between gap-2 px-5 pb-5 pt-4">
            <button
              type="button"
              onClick={() => setI(Math.max(0, i - 1))}
              disabled={i === 0}
              className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-paper hover:bg-ink-3 disabled:opacity-30"
            >
              <ArrowLeft className="size-4" aria-hidden /> Back
            </button>
            <button
              type="button"
              onClick={() => (last ? onClose() : setI(i + 1))}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-6 text-sm font-bold text-ink hover:bg-white"
            >
              {last ? (
                <>
                  Start using <Check className="size-4" aria-hidden />
                </>
              ) : (
                <>
                  Next: {HELP[chapters[i + 1]].title} <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
