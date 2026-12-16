"use client";

import { Check } from "lucide-react";
import type { Filters } from "@/lib/catalogue";
import type { Catalogue } from "@/lib/types";

export function FilterPanel({
  catalogue,
  filters,
  onChange,
  showCategories = true,
}: {
  catalogue: Catalogue;
  filters: Filters;
  onChange: (f: Filters) => void;
  showCategories?: boolean;
}) {
  const count = (key: "category" | "brand", value: string) =>
    catalogue.products.filter((p) => p[key] === value).length;

  const toggleBrand = (b: string) =>
    onChange({
      ...filters,
      brands: filters.brands.includes(b) ? filters.brands.filter((x) => x !== b) : [...filters.brands, b],
    });

  return (
    <div className="flex flex-col gap-8">
      {showCategories && (
        <section>
          <h2 className="px-3 text-xs font-bold uppercase tracking-[0.16em] text-slate">Categories</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {[null, ...catalogue.categories].map((c) => {
              const active = filters.category === c;
              return (
                <li key={c ?? "all"}>
                  <button
                    type="button"
                    onClick={() => onChange({ ...filters, category: c })}
                    aria-pressed={active}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-semibold transition-colors ${
                      active ? "bg-paper text-ink" : "text-paper hover:bg-ink-3"
                    }`}
                  >
                    {c ?? "All watches"}
                    <span className={`text-xs font-bold ${active ? "text-slate" : "text-slate"}`}>
                      {c ? count("category", c) : catalogue.products.length}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="px-3 text-xs font-bold uppercase tracking-[0.16em] text-slate">Brands</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {catalogue.brands.map((b) => {
            const on = filters.brands.includes(b);
            return (
              <li key={b}>
                <button
                  type="button"
                  onClick={() => toggleBrand(b)}
                  aria-pressed={on}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-semibold text-paper transition-colors hover:bg-ink-3"
                >
                  <span
                    className={`flex size-5 items-center justify-center rounded-md border transition-colors ${
                      on ? "border-sky bg-sky text-ink" : "border-line-dark bg-ink"
                    }`}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                  </span>
                  <span className="flex-1">{b}</span>
                  <span className="text-xs font-bold text-slate">{count("brand", b)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="px-3 text-xs font-bold uppercase tracking-[0.16em] text-slate">Availability</h2>
        <button
          type="button"
          role="switch"
          aria-checked={filters.hideSoldOut}
          onClick={() => onChange({ ...filters, hideSoldOut: !filters.hideSoldOut })}
          className="mt-2 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[0.95rem] font-semibold text-paper hover:bg-ink-3"
        >
          Hide sold out
          <span
            className={`relative h-6 w-11 rounded-full transition-colors ${filters.hideSoldOut ? "bg-sky" : "bg-ink-3"}`}
          >
            <span
              className={`absolute top-1 size-4 rounded-full bg-paper transition-transform ${
                filters.hideSoldOut ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </section>
    </div>
  );
}
