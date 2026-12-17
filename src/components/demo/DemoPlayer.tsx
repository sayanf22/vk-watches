"use client";

/**
 * Video-style walkthrough that plays a scripted demo on a small copy of the
 * real screen: a pointer moves to the real buttons, taps them, the screen
 * changes, and a caption explains each step. Built in HTML/CSS (no video files),
 * so it stays sharp, light and always matches the interface.
 */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";

export interface Beat<S> {
  /** Caption for this step. */
  say: string;
  /** data-demo id of the element the pointer goes to. */
  at?: string;
  /** Press the element. */
  tap?: boolean;
  /** Screen change after the tap (or after arriving). */
  then?: (s: S) => S;
  /** How long to stay on this step after the change. */
  ms?: number;
}

export interface Demo<S> {
  title: string;
  theme: "admin" | "customer";
  initial: S;
  screen: (s: S) => React.ReactNode;
  beats: Beat<S>[];
}

export type AnyDemo = Demo<unknown>;
export const demo = <S,>(d: Demo<S>) => d as unknown as AnyDemo;

export const SCREEN_W = 600;
export const SCREEN_H = 380;
const MOVE_MS = 800;
const TAP_MS = 260;
const HOLD_MS = 2600;

type Phase = "move" | "tap" | "hold";
interface T {
  i: number;
  phase: Phase;
  playing: boolean;
  ended: boolean;
}
type A = { t: "next" } | { t: "go"; i: number } | { t: "play" } | { t: "pause" } | { t: "restart" };

function reducer(n: number) {
  return (s: T, a: A): T => {
    switch (a.t) {
      case "play":
        return s.ended ? { i: 0, phase: "move", playing: true, ended: false } : { ...s, playing: true };
      case "pause":
        return { ...s, playing: false };
      case "restart":
        return { i: 0, phase: "move", playing: true, ended: false };
      case "go":
        return { i: Math.max(0, Math.min(n - 1, a.i)), phase: "hold", playing: false, ended: false };
      case "next":
        if (s.phase === "move") return { ...s, phase: "tap" };
        if (s.phase === "tap") return { ...s, phase: "hold" };
        if (s.i >= n - 1) return { ...s, playing: false, ended: true };
        return { ...s, i: s.i + 1, phase: "move" };
    }
  };
}

export function DemoPlayer({
  demo: d,
  autoplay = true,
  onEnded,
  className = "",
}: {
  demo: AnyDemo;
  autoplay?: boolean;
  onEnded?: () => void;
  className?: string;
}) {
  const n = d.beats.length;
  const reduce = useMemo(() => reducer(n), [n]);
  const [t, dispatch] = useReducer(reduce, { i: 0, phase: "move", playing: autoplay, ended: false });
  const wrap = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [visible, setVisible] = useState(true);
  const [started, setStarted] = useState(autoplay);
  const beat = d.beats[t.i];

  // Screen state = every change up to now.
  const state = useMemo(() => {
    let s = d.initial;
    for (let k = 0; k < t.i; k++) s = d.beats[k].then?.(s) ?? s;
    if (t.phase === "hold" && beat.then) s = beat.then(s);
    return s;
  }, [d, t.i, t.phase, beat]);

  // Fit the fixed-size screen to the available width.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / SCREEN_W));
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const running = t.playing && visible;

  // Timeline.
  useEffect(() => {
    if (!running) return;
    const hasTarget = !!beat.at;
    const ms = t.phase === "move" ? (hasTarget ? MOVE_MS : 120) : t.phase === "tap" ? (beat.tap ? TAP_MS : 0) : (beat.ms ?? HOLD_MS);
    const id = setTimeout(() => dispatch({ t: "next" }), ms);
    return () => clearTimeout(id);
  }, [running, t.i, t.phase, beat]);

  useEffect(() => {
    if (t.ended) onEnded?.();
  }, [t.ended, onEnded]);

  // Pointer + highlight, done on the DOM so the timeline never re-renders the screen for it.
  useEffect(() => {
    const sc = screen.current;
    const cu = cursor.current;
    if (!sc || !cu) return;
    sc.querySelectorAll(".demo-hot,.demo-press").forEach((e) => e.classList.remove("demo-hot", "demo-press"));
    const el = beat.at ? sc.querySelector<HTMLElement>(`[data-demo="${beat.at}"]`) : null;
    if (!el) {
      cu.style.opacity = "0";
      return;
    }
    const r = el.getBoundingClientRect();
    const base = sc.getBoundingClientRect();
    const k = base.width / SCREEN_W || 1;
    const x = (r.left - base.left + r.width * 0.62) / k;
    const y = (r.top - base.top + r.height * 0.62) / k;
    cu.style.opacity = "1";
    cu.style.transform = `translate(${x}px, ${y}px)`;
    el.classList.add("demo-hot");
    if (t.phase === "tap" && beat.tap) {
      el.classList.add("demo-press");
      cu.classList.remove("demo-tap");
      void cu.offsetWidth;
      cu.classList.add("demo-tap");
    }
  }, [beat, t.phase, state, scale]);

  const dark = d.theme === "customer";
  const progress = (k: number) => (k < t.i || t.ended ? 1 : k > t.i ? 0 : t.phase === "hold" ? 1 : 0.5);

  return (
    <div className={`overflow-hidden rounded-[1.25rem] border ${dark ? "border-line-dark bg-ink-2" : "border-line bg-white"} ${className}`}>
      <div
        ref={wrap}
        className={`relative w-full cursor-pointer select-none overflow-hidden ${dark ? "bg-ink" : "bg-paper"}`}
        style={{ height: SCREEN_H * scale }}
        onClick={() => {
          setStarted(true);
          dispatch({ t: t.playing ? "pause" : "play" });
        }}
        role="img"
        aria-label={`${d.title} walkthrough`}
      >
        <div
          ref={screen}
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}
          aria-hidden
          inert
        >
          {d.screen(state)}
          <div ref={cursor} className="demo-cursor pointer-events-none absolute left-0 top-0 z-50" style={{ opacity: 0 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" className="drop-shadow-md">
              <path d="M4 2 L4 19 L8.5 14.8 L11.6 21.5 L14.6 20.1 L11.6 13.6 L18 13.4 Z" fill="#161616" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            <span className="demo-ring absolute -left-2.5 -top-2.5 size-7 rounded-full border-2 border-sky" />
          </div>
        </div>

        {(!started || t.ended) && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-ink/45">
            <span className="flex items-center gap-2.5 rounded-full bg-paper px-5 py-3 text-sm font-extrabold text-ink shadow-xl">
              {t.ended ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4 fill-ink" aria-hidden />}
              {t.ended ? "Play again" : `Watch: ${d.title}`}
            </span>
          </div>
        )}
      </div>

      <div className={`flex flex-col gap-3 px-4 pb-4 pt-3 ${dark ? "text-paper" : "text-ink"}`}>
        <div className="flex gap-1" aria-hidden>
          {d.beats.map((b, k) => (
            <button
              key={k}
              type="button"
              tabIndex={-1}
              onClick={() => {
                setStarted(true);
                dispatch({ t: "go", i: k });
              }}
              className={`h-1.5 flex-1 overflow-hidden rounded-full ${dark ? "bg-ink-3" : "bg-line"}`}
            >
              <span
                className={`block h-full rounded-full transition-[width] duration-500 ${dark ? "bg-sky" : "bg-ink"}`}
                style={{ width: `${progress(k) * 100}%` }}
              />
            </button>
          ))}
        </div>
        <div className="flex items-start gap-3">
          <p className="min-h-[3rem] flex-1 text-sm font-semibold leading-snug sm:text-[0.95rem]" aria-live="polite">
            <span className={`mr-1.5 text-xs font-extrabold uppercase tracking-[0.1em] ${dark ? "text-sky" : "text-[#2b5fb3]"}`}>
              {t.i + 1}/{n}
            </span>
            {beat.say}
          </p>
          <div className="flex shrink-0 gap-1">
            <CtrlBtn dark={dark} label="Previous step" onClick={() => { setStarted(true); dispatch({ t: "go", i: t.i - 1 }); }} disabled={t.i === 0}>
              <ChevronLeft className="size-4" aria-hidden />
            </CtrlBtn>
            <CtrlBtn
              dark={dark}
              label={t.playing ? "Pause" : t.ended ? "Play again" : "Play"}
              primary
              onClick={() => {
                setStarted(true);
                dispatch({ t: t.ended ? "restart" : t.playing ? "pause" : "play" });
              }}
            >
              {t.playing ? <Pause className="size-4" aria-hidden /> : t.ended ? <RotateCcw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            </CtrlBtn>
            <CtrlBtn dark={dark} label="Next step" onClick={() => { setStarted(true); dispatch({ t: "go", i: t.i + 1 }); }} disabled={t.i >= n - 1}>
              <ChevronRight className="size-4" aria-hidden />
            </CtrlBtn>
          </div>
        </div>
      </div>
    </div>
  );
}

function CtrlBtn({
  children,
  label,
  onClick,
  disabled,
  primary,
  dark,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  dark: boolean;
}) {
  const cls = primary
    ? dark
      ? "bg-paper text-ink hover:bg-white"
      : "bg-ink text-paper hover:bg-ink-3"
    : dark
      ? "bg-ink-3 text-paper hover:bg-line-dark"
      : "bg-paper text-ink hover:bg-line";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`flex size-9 items-center justify-center rounded-full transition-colors disabled:opacity-30 ${cls}`}
    >
      {children}
    </button>
  );
}
