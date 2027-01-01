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
    <div className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] p-1 ring-1 ring-white/[0.1]" role="group" aria-label={label}>
      <button
        type="button"
        aria-label="One less"
        disabled={value === null}
        onClick={() => onChange(value && value > 1 ? value - 1 : null)}
        className={`flex ${btn} items-center justify-center rounded-full text-white transition-[background-color,scale] duration-200 hover:bg-white/10 active:scale-85 disabled:opacity-30`}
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
        className={`flex ${btn} items-center justify-center rounded-full bg-gradient-to-b from-[#3d72f6] to-[#1c47c4] text-white shadow-[0_8px_20px_-10px_rgba(61,114,246,1)] transition-[scale,filter] duration-200 hover:brightness-110 active:scale-85`}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
