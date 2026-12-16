"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_QTY } from "@/lib/list";

/**
 * Optional quantity: "–" means not chosen. Minus from 1 goes back to not chosen.
 */
export function QtyStepper({
  value,
  onChange,
  size = "md",
  label = "Quantity",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  size?: "sm" | "md";
  label?: string;
}) {
  const btn = size === "sm" ? "size-9" : "size-11";
  const box = size === "sm" ? "h-9 w-12 text-sm" : "h-11 w-16 text-base";
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line-dark bg-ink p-1" role="group" aria-label={label}>
      <button
        type="button"
        aria-label="One less"
        disabled={value === null}
        onClick={() => onChange(value && value > 1 ? value - 1 : null)}
        className={`flex ${btn} items-center justify-center rounded-full text-paper transition-colors hover:bg-ink-3 disabled:opacity-30`}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <input
        value={value ?? ""}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, "").slice(0, 3));
          onChange(n > 0 ? Math.min(MAX_QTY, n) : null);
        }}
        inputMode="numeric"
        placeholder="–"
        aria-label={`${label} (optional)`}
        className={`${box} rounded-full bg-transparent text-center font-bold text-paper placeholder:text-slate focus:outline-none`}
      />
      <button
        type="button"
        aria-label="One more"
        onClick={() => onChange(Math.min(MAX_QTY, (value ?? 0) + 1))}
        className={`flex ${btn} items-center justify-center rounded-full bg-ink-3 text-paper transition-colors hover:bg-line-dark`}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
