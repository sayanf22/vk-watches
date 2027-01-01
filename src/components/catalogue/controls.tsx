"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownUp, Check, ChevronDown } from "lucide-react";
import { SORTS, type SortKey } from "@/lib/catalogue";

/** A row of choices where the blue pill slides to the chosen one. */
export function Segmented({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { key: string | null; label: string; count: number }[];
  value: string | null;
  onChange: (key: string | null) => void;
}) {
  const scroller = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);

  const place = useCallback(() => {
    const t = track.current;
    const th = thumb.current;
    const on = t?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!th) return;
    th.style.opacity = on ? "1" : "0";
    if (!on) return;
    th.style.width = `${on.offsetWidth}px`;
    th.style.transform = `translateX(${on.offsetLeft}px)`;
  }, []);

  const signature = items.map((i) => `${i.label}${i.count}`).join("|");
  useLayoutEffect(() => {
    place();
    // No slide on the first placement; later changes animate.
    const raf = requestAnimationFrame(() => thumb.current?.setAttribute("data-ready", "true"));
    return () => cancelAnimationFrame(raf);
  }, [value, signature, place]);

  useEffect(() => {
    const ro = new ResizeObserver(place);
    if (track.current) ro.observe(track.current);
    document.fonts?.ready.then(place);
    return () => ro.disconnect();
  }, [place]);

  // On a phone, keep the chosen pill in view without moving the page.
  useEffect(() => {
    const s = scroller.current;
    const on = track.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!s || !on || s.scrollWidth <= s.clientWidth) return;
    s.scrollTo({ left: on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [value]);

  return (
    <nav
      ref={scroller}
      aria-label={label}
      className="no-scrollbar -mx-5 -my-3 overflow-x-auto px-5 py-3 sm:-mx-8 sm:px-8 lg:-mx-6 lg:px-6"
    >
      <div ref={track} className="seg w-max">
        <span ref={thumb} aria-hidden className="seg-thumb" style={{ width: 0 }} />
        {items.map((it) => {
          const active = value === it.key;
          return (
            <button
              key={it.key ?? "all"}
              type="button"
              onClick={() => onChange(it.key)}
              aria-pressed={active}
              className="seg-item inline-flex h-10 items-center gap-2 px-4 text-[0.86rem] font-bold sm:h-11 sm:px-5 sm:text-sm"
            >
              {it.label}
              <span
                className={`min-w-5 rounded-full px-1.5 text-[0.68rem] font-extrabold leading-5 transition-colors duration-300 ${
                  active ? "bg-white/20 text-white" : "bg-white/[0.07] text-slate"
                }`}
              >
                {it.count}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Sort drop-down with an animated menu. Arrow keys move, Enter picks, Esc closes. */
export function SortMenu({ value, onChange }: { value: SortKey; onChange: (v: SortKey) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = SORTS.find((s) => s.key === value) ?? SORTS[0];

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')?.focus();
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onKeys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return close();
    if (e.key === "Tab") return setOpen(false);
    const opts = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const i = opts.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? opts.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    opts[(next + opts.length) % opts.length]?.focus();
  };

  return (
    <div ref={wrap} className="relative" onKeyDown={open ? onKeys : undefined}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Sort by: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        className="btn btn-ghost h-12 px-5 text-sm"
      >
        <ArrowDownUp className="size-4 text-royal-text" aria-hidden />
        {current.label}
        <ChevronDown className={`size-4 text-mist transition-transform duration-300 ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div role="listbox" aria-label="Sort by" className="menu absolute right-0 top-[calc(100%+0.6rem)] z-20 w-60 rounded-[1.25rem] p-1.5">
          {SORTS.map((s, i) => (
            <button
              key={s.key}
              type="button"
              role="option"
              aria-selected={s.key === value}
              onClick={() => {
                onChange(s.key);
                close();
              }}
              className={`menu-item flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold ${
                s.key === value ? "text-white" : "text-mist"
              }`}
              style={{ animationDelay: `${40 + i * 35}ms` }}
            >
              {s.label}
              {s.key === value && <Check className="bump size-4 text-royal-text" strokeWidth={3} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
