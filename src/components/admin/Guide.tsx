"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { Role } from "@/lib/admin/db";

/**
 * Short animated walkthrough, shown once per role and replayable from "How to use".
 * Plays like a small video (each step advances on its own after 6 s), built in
 * HTML/CSS, no video files. Skippable at any time.
 */

interface Step {
  title: string;
  text: string;
  rows: string[];
  action: string;
}

const STEPS: Record<Role, Step[]> = {
  super: [
    { title: "Welcome, this is your control panel", text: "You can see and change everything here: approvals, products, stock and sales.", rows: ["Approvals", "Products & stock", "Sales"], action: "Open" },
    { title: "Approve every login", text: "When a customer or team member signs in, they appear in Approvals with their name, number and type. Requests cancel after 2 minutes.", rows: ["Rahul Sharma · Reseller", "+91 98765 43210", "Waiting 0:42"], action: "Approve" },
    { title: "Choose how long they stay", text: "Before approving a customer, pick 2 h, 4 h, 8 h or 1 day. When the time ends they're logged out by themselves.", rows: ["2 h   4 h   8 h   1 day", "Rahul Sharma · Reseller", "Approve for 4 h"], action: "Approve" },
    { title: "Add time or log out", text: "Who's online shows everyone inside and when each session ends. Tap +30 min, +1 h or +2 h to give more time, or Log out to end it now.", rows: ["Anil Traders · ends 6:40 pm", "+30 min   +1 h   +2 h", "Neha Gupta · ends 7:10 pm"], action: "+1 h" },
    { title: "Three access codes", text: "Wholesalers, resellers and normal users each get their own code, and each code shows only its own prices.", rows: ["Wholesaler · VKW-WS26", "Reseller · VKW-RS26", "Normal user · VKW-NU26"], action: "Change code" },
    { title: "Team logins", text: "Create logins for staff and accounts. You can reset a password or turn a login off at any time.", rows: ["Ravi · Staff", "Priya · Accounts", "New login"], action: "Add login" },
    { title: "Customer enquiries", text: "Customers send one watch or a whole list on WhatsApp. Each message has names, codes, prices, quantities and links. Set the number in Settings.", rows: ["1. Heritage Diver 41 × 2", "2. Pulse S · qty not decided", "Link to each watch"], action: "Send" },
    { title: "Help on every page", text: "Tap How this page works at the top of any page for step-by-step help, or open Help in the menu for everything in one place.", rows: ["How this page works", "Help", "Play the short guide"], action: "Open" },
  ],
  staff: [
    { title: "Welcome to the Staff panel", text: "You add products, photos and stock for all 3 warehouses.", rows: ["Products", "Stock", "Warehouses"], action: "Open" },
    { title: "Add a product", text: "Add photos, name, brand, category and the 3 prices. The first photo is the cover customers see.", rows: ["Photos", "Name, brand, category", "Wholesale · Reseller · Normal price"], action: "Save product" },
    { title: "Add stock", text: "In Stock, pick a product and a warehouse, then add units. You can also move units between warehouses.", rows: ["Warehouse 1 · 4 units", "Warehouse 2 · 2 units", "Warehouse 3 · 0 units"], action: "Add stock" },
    { title: "Categories and brands", text: "Create your own categories and brands. Customers filter the catalogue by them.", rows: ["Men", "Women", "Smart"], action: "Add" },
    { title: "Sold out is automatic", text: "When all warehouses reach 0, customers see Sold out. Add stock and it shows again.", rows: ["Total stock · 0", "Customers see: Sold out", "Add stock to show it again"], action: "Got it" },
    { title: "Help on every page", text: "Tap How this page works at the top of any page for step-by-step help, or open Help in the menu.", rows: ["How this page works", "Help", "Play the short guide"], action: "Open" },
  ],
  accounts: [
    { title: "Welcome to the Accounts panel", text: "You record sales and goods returns for all 3 warehouses.", rows: ["Sales", "Goods returns", "Payment modes"], action: "Open" },
    { title: "Record a sale", text: "Enter the customer, pick the watches and warehouse, check the rate and choose how they paid. Stock goes down by itself.", rows: ["Customer name & mobile", "Watch · qty · rate", "Paid by UPI"], action: "Save sale" },
    { title: "Goods return", text: "Find the sale, pick what came back and the warehouse it goes to. Stock goes back up by itself.", rows: ["Sale #1003", "Chrono 43 · 1 unit", "Back to Warehouse 3"], action: "Save return" },
    { title: "Payment modes", text: "Add or turn off payment modes such as cash, UPI or bank transfer.", rows: ["Cash", "UPI", "Bank transfer"], action: "Add" },
    { title: "Help on every page", text: "Tap How this page works at the top of any page for step-by-step help, or open Help in the menu.", rows: ["How this page works", "Help", "Play the short guide"], action: "Open" },
  ],
};

const STEP_MS = 7000;
export const OPEN_GUIDE_EVENT = "vk:guide:open";
const seenKey = (role: Role) => `vk.guide.seen.${role}`;
const GUIDE_EVT = "vk:guide";

/** Opens the guide automatically the first time each role signs in. */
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
  const steps = STEPS[role];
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

  const last = i === steps.length - 1;
  const step = steps[i];
  const next = () => (last ? onClose() : setI(i + 1));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="How to use"
      className="admin-dialog m-0 mt-auto max-h-[96dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] bg-ink p-0 text-paper backdrop:bg-ink/70 sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-xl sm:rounded-[1.75rem]"
    >
      {open && (
        <div className="flex flex-col">
          <div className="flex gap-1.5 px-5 pt-5" aria-hidden>
            {steps.map((s, k) => (
              <span key={s.title} className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-3">
                {k < i && <span className="block h-full w-full bg-paper" />}
                {k === i && (
                  <span
                    key={i}
                    className="guide-fill block h-full bg-paper"
                    style={{ animationDuration: `${STEP_MS}ms` }}
                    onAnimationEnd={next}
                  />
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between px-5 pt-4">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-sky">
              How to use · {i + 1} of {steps.length}
            </span>
            <button type="button" onClick={onClose} className="rounded-full px-3 py-1.5 text-sm font-bold text-mist hover:bg-ink-3 hover:text-paper">
              Skip guide
            </button>
          </div>

          <div className="px-5 pt-4">
            <Scene key={`${role}-${i}`} step={step} />
          </div>

          <div className="px-5 pb-2 pt-5" aria-live="polite">
            <h2 key={`t${i}`} className="animate-rise text-xl font-extrabold sm:text-2xl">{step.title}</h2>
            <p key={`p${i}`} className="animate-rise mt-2 text-base text-mist">{step.text}</p>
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
              onClick={next}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-6 text-sm font-bold text-ink hover:bg-white"
            >
              {last ? (
                <>
                  Start using <Check className="size-4" aria-hidden />
                </>
              ) : (
                <>
                  Next <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** A small moving picture of the screen: rows slide in, a finger taps the button, it turns to a tick. */
function Scene({ step }: { step: Step }) {
  return (
    <div className="relative overflow-hidden rounded-[1.25rem] bg-paper p-4 text-ink" aria-hidden>
      <div className="flex items-center gap-1.5 pb-3">
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="ml-2 h-2.5 w-24 rounded-full bg-line" />
      </div>
      <div className="flex flex-col gap-2">
        {step.rows.map((r, k) => (
          <div
            key={r}
            className="guide-row flex items-center gap-3 rounded-xl bg-white px-3.5 py-3"
            style={{ animationDelay: `${250 + k * 380}ms` }}
          >
            <span className="size-7 shrink-0 rounded-lg bg-paper" />
            <span className="truncate text-sm font-bold">{r}</span>
          </div>
        ))}
      </div>
      <div className="relative mt-3 flex justify-end">
        <span className="guide-btn relative inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-paper">
          <span className="guide-btn-label">{step.action}</span>
          <Check className="guide-btn-tick absolute left-1/2 size-5 -translate-x-1/2" aria-hidden />
        </span>
        <span className="guide-finger absolute right-8 top-0.5 size-9 rounded-full border-2 border-white bg-sky/80" />
      </div>
    </div>
  );
}
