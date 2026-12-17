"use client";

import { useEffect, useRef } from "react";
import { Clock, KeyRound, ListPlus, MessageCircle, Search, ShieldCheck, UserCheck, X, type LucideIcon } from "lucide-react";
import { DemoPlayer } from "@/components/demo/DemoPlayer";
import { customerDemo } from "@/components/demo/scripts";

export interface HelpStep {
  icon: LucideIcon;
  title: string;
  text: string;
  points?: string[];
}

export const CUSTOMER_STEPS: HelpStep[] = [
  {
    icon: KeyRound,
    title: "Enter your access code",
    text: "VK Watches gives you a code. Type it on the first page and tap Continue.",
    points: ["Capital letters or small letters both work.", "After 5 wrong tries you wait 1 minute before trying again."],
  },
  {
    icon: UserCheck,
    title: "Add your name and mobile, then wait",
    text: "Your request goes to VK Watches. Keep the page open while they approve it.",
    points: [
      "Approval usually takes a few seconds. The page opens the catalogue by itself.",
      "If nobody approves it within 2 minutes, the request cancels and you can send it again.",
      "Every visit needs a fresh approval.",
    ],
  },
  {
    icon: Search,
    title: "Browse the collection",
    text: "Pick a category at the top, filter by brand, search by name or code, and sort by price or newest.",
    points: ["Tap a watch to see all its photos and details.", "Sold out watches stay visible at the end of the list."],
  },
  {
    icon: ListPlus,
    title: "Add watches to your list",
    text: "Tap + on a watch, or Add to my list inside it. Your list button at the top shows how many you've picked.",
    points: [
      "Quantity is optional. Set it if you know how many you want, or leave it empty.",
      "You can change quantities or remove watches inside My list.",
    ],
  },
  {
    icon: MessageCircle,
    title: "Send it on WhatsApp",
    text: "Send one watch from its page, or your whole list from My list. WhatsApp opens with everything already typed.",
    points: [
      "The message has each watch's name, code, price, quantity and a link to it.",
      "Add a note if you like, then just press send in WhatsApp.",
    ],
  },
  {
    icon: Clock,
    title: "Your session time",
    text: "The clock at the top shows how long you can stay. When it ends you're logged out and can request access again.",
    points: ["VK Watches can give you more time if you need it.", "Log out any time with the button at the top."],
  },
  {
    icon: ShieldCheck,
    title: "Your prices",
    text: "Prices you see are set for your account type by VK Watches.",
  },
];

export function HelpSteps({ steps, tone = "dark" }: { steps: HelpStep[]; tone?: "dark" | "light" }) {
  const dark = tone === "dark";
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((s, i) => (
        <li key={s.title} className={`flex gap-4 rounded-2xl p-4 ${dark ? "bg-ink" : "bg-paper"}`}>
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${dark ? "bg-ink-3 text-sky" : "bg-white text-ink"}`}
          >
            <s.icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className={`text-xs font-bold uppercase tracking-[0.14em] ${dark ? "text-slate" : "text-slate"}`}>Step {i + 1}</p>
            <p className="mt-0.5 text-base font-extrabold">{s.title}</p>
            <p className={`mt-1 text-sm ${dark ? "text-mist" : "text-slate"}`}>{s.text}</p>
            {s.points && (
              <ul className={`mt-2 flex flex-col gap-1 text-sm ${dark ? "text-mist" : "text-slate"}`}>
                {s.points.map((pt) => (
                  <li key={pt} className="flex gap-2">
                    <span className={`mt-2 size-1.5 shrink-0 rounded-full ${dark ? "bg-sky" : "bg-ink"}`} aria-hidden />
                    {pt}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function HowItWorksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="How it works"
      className="admin-dialog m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] border border-line-dark bg-ink-2 p-0 text-paper backdrop:bg-black/75 sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:rounded-[1.75rem]"
    >
      {open && (
        <div className="flex max-h-[94dvh] flex-col">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky">Guide</p>
              <h2 className="text-xl font-extrabold sm:text-2xl">How the catalogue works</h2>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center rounded-full bg-ink-3">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto overscroll-contain px-3 pb-3 sm:px-4">
            <div className="px-1 pb-3">
              <DemoPlayer demo={customerDemo} autoplay />
              <p className="mt-2 px-1 text-xs font-semibold text-slate">A 30-second tour. Tap it to pause, or read the steps below.</p>
            </div>
            <HelpSteps steps={CUSTOMER_STEPS} />
          </div>
          <div className="border-t border-line-dark p-4">
            <button type="button" onClick={onClose} className="h-13 w-full rounded-full bg-paper text-base font-bold text-ink">
              Got it
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
