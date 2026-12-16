"use client";

import { useState } from "react";
import { CircleHelp, KeyRound, ListPlus, MessageCircle, UserCheck } from "lucide-react";
import { HowItWorksDialog } from "@/components/catalogue/HowItWorks";

const STEPS = [
  { icon: KeyRound, title: "Enter your code", text: "The access code VK Watches gave you." },
  { icon: UserCheck, title: "Wait for approval", text: "Add name and mobile. Approval takes a few seconds, up to 2 minutes." },
  { icon: ListPlus, title: "Browse and pick", text: "Add watches to your list, quantity optional." },
  { icon: MessageCircle, title: "Send on WhatsApp", text: "One tap sends names, codes, prices and links." },
];

export function GateHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ol className="mt-8 grid gap-2.5 sm:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-2xl border border-line-dark bg-ink/80 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink-3 text-sky">
              <s.icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-extrabold text-paper">
                {i + 1}. {s.title}
              </span>
              <span className="mt-0.5 block text-sm text-mist">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex items-center gap-2 rounded-full border border-line-dark bg-ink-2 px-5 py-3 text-sm font-bold text-paper hover:border-mist/40"
      >
        <CircleHelp className="size-4" aria-hidden /> Full guide: how it works
      </button>
      <HowItWorksDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
