"use client";

/**
 * Small charts for the admin panel. Bars are plain HTML (so labels stay readable
 * on a phone), the donut is SVG. No chart library.
 */
import { formatPrice } from "@/lib/catalogue";

export const CHART_COLORS = ["#161616", "#6FA8FF", "#64748B", "#2f9d64", "#d9a441", "#c0554f", "#8a6fe0", "#B9BDC7"];

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
export const compactMoney = (n: number) => `₹${compact.format(n)}`;

export interface BarDatum {
  label: string;
  /** Main bar (income or spend). */
  a: number;
  /** Second bar (expense). */
  b?: number;
  hint?: string;
  active?: boolean;
}

export function BarChart({
  data,
  height = 150,
  colorA = "#161616",
  colorB = "#6FA8FF",
  labelEvery = 1,
  legend,
  onSelect,
}: {
  data: BarDatum[];
  height?: number;
  colorA?: string;
  colorB?: string;
  labelEvery?: number;
  legend?: [string, string?];
  onSelect?: (i: number) => void;
}) {
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b ?? 0]));
  const h = (v: number) => (v > 0 ? `${Math.max(3, (v / max) * 100)}%` : "0%");
  return (
    <div>
      {legend && (
        <div className="mb-2 flex items-center gap-4 text-xs font-bold text-slate">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: colorA }} /> {legend[0]}
          </span>
          {legend[1] && (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: colorB }} /> {legend[1]}
            </span>
          )}
          <span className="ml-auto font-semibold">Highest {compactMoney(max)}</span>
        </div>
      )}
      <div className="flex items-end gap-[3px] border-b border-line" style={{ height }} role="img" aria-label="Bar chart">
        {data.map((d, i) => (
          <button
            key={i}
            type="button"
            tabIndex={onSelect ? 0 : -1}
            disabled={!onSelect}
            onClick={() => onSelect?.(i)}
            title={d.hint ?? `${d.label}: ${formatPrice(d.a)}${d.b !== undefined ? ` / ${formatPrice(d.b)}` : ""}`}
            className={`flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-t ${d.active ? "bg-paper" : ""} ${onSelect ? "cursor-pointer hover:bg-paper" : "cursor-default"}`}
          >
            <span className="w-full rounded-t-[3px] transition-[height] duration-500" style={{ height: h(d.a), background: colorA, minWidth: 2 }} />
            {d.b !== undefined && <span className="w-full rounded-t-[3px] transition-[height] duration-500" style={{ height: h(d.b), background: colorB, minWidth: 2 }} />}
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px]" aria-hidden>
        {data.map((d, i) => (
          <span key={i} className="min-w-0 flex-1 truncate text-center text-[0.62rem] font-semibold text-slate sm:text-[0.7rem]">
            {i % labelEvery === 0 ? d.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface Slice { label: string; value: number }

export function Donut({ slices, centerLabel, centerValue }: { slices: Slice[]; centerLabel: string; centerValue: string }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative size-40 shrink-0 sm:size-44">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90" role="img" aria-label={`${centerLabel} ${centerValue}`}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="#eceef1" strokeWidth="18" />
          {total > 0 &&
            slices.map((s, i) => {
              const len = (s.value / total) * C;
              const el = (
                <circle
                  key={s.label}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={CHART_COLORS[i % CHART_COLORS.length]}
                  strokeWidth="18"
                  strokeDasharray={`${Math.max(0, len - (slices.length > 1 ? 1.5 : 0))} ${C}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[0.68rem] font-bold uppercase tracking-[0.1em] text-slate">{centerLabel}</span>
          <span className="text-lg font-extrabold">{centerValue}</span>
        </span>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{s.label}</span>
            <span className="shrink-0 text-xs font-semibold text-slate">{total ? Math.round((s.value / total) * 100) : 0}%</span>
            <span className="w-20 shrink-0 text-right font-extrabold">{formatPrice(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Progress({ value, max, danger }: { value: number; max: number; danger?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const over = max > 0 && value > max;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${over || danger ? "bg-[#c0554f]" : pct > 80 ? "bg-[#d9a441]" : "bg-ink"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
