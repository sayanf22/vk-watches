"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

/** Desktop brand filter: a button with a small checklist popover. */
export function BrandMenu({
  brands,
  selected,
  counts,
  onChange,
}: {
  brands: string[];
  selected: string[];
  counts: Record<string, number>;
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const label = selected.length === 0 ? "All brands" : selected.length === 1 ? selected[0] : `${selected.length} brands`;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex h-12 items-center gap-2 rounded-full border px-5 text-sm font-bold transition-colors ${
          selected.length ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2 text-paper hover:border-mist/40"
        }`}
      >
        <span className="max-w-40 truncate">{label}</span>
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="animate-rise absolute right-0 top-14 z-40 w-64 rounded-2xl border border-line-dark bg-ink-2 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]">
          <ul className="max-h-80 overflow-y-auto">
            {brands.map((b) => {
              const on = selected.includes(b);
              return (
                <li key={b}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange(on ? selected.filter((x) => x !== b) : [...selected, b])}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-paper hover:bg-ink-3"
                  >
                    <span
                      className={`flex size-5 items-center justify-center rounded-md border ${on ? "border-sky bg-sky text-ink" : "border-line-dark bg-ink"}`}
                    >
                      {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                    </span>
                    <span className="flex-1">{b}</span>
                    <span className="text-xs font-bold text-slate">{counts[b] ?? 0}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="mt-1 w-full rounded-xl px-3 py-2.5 text-left text-sm font-bold text-sky hover:bg-ink-3"
            >
              Show all brands
            </button>
          )}
        </div>
      )}
    </div>
  );
}
