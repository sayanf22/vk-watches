"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Catalogue hero: three slides on a steady 6 s timer.
 * A change pushes the whole scene sideways; the blue "next" panel thins to a line and reopens.
 * Drag or swipe the slide to move; with a mouse, a ring follows the pointer and stretches.
 * The active dot's ring is the timer. It waits (keeping progress) only while the hero is off
 * screen or the tab is hidden, never on hover. No auto-advance with reduced motion.
 */
export type HeroAction = "collection" | "brands" | "premium";

interface Slide {
  img: string;
  alt: string;
  /** Where the watch sits in the photo, so it stays visible when cropped. */
  pos: string;
  /** Tone tweak so each photo sits well on black. */
  filter: string;
  label: string;
  eyebrow: string;
  title: [string, string];
  text: string;
  cta: string;
  action: HeroAction;
}

const SLIDES: Slide[] = [
  {
    img: "/hero/hero-1",
    alt: "A steel watch resting on dark stone",
    pos: "46% 50%",
    filter: "brightness(1.18) contrast(1.08)",
    label: "Collection",
    eyebrow: "VK Watches",
    title: ["The", "collection"],
    text: "Watches for men, women and unisex, all in one place.",
    cta: "Browse watches",
    action: "collection",
  },
  {
    img: "/hero/hero-2",
    alt: "A dark blue watch with a mesh strap on grey stone",
    pos: "68% 60%",
    filter: "brightness(0.74) contrast(1.28) saturate(1.25)",
    label: "Brands",
    eyebrow: "Shop by brand",
    title: ["Find your", "brand"],
    text: "Pick a brand to see every watch we have from it.",
    cta: "See brands",
    action: "brands",
  },
  {
    img: "/hero/hero-3",
    alt: "A black chronograph held in an open hand",
    pos: "60% 45%",
    filter: "brightness(1.35) contrast(1.12)",
    label: "Premium",
    eyebrow: "Premium Range",
    title: ["Premium", "range"],
    text: "A closer look at our premium pieces.",
    cta: "View Premium Range",
    action: "premium",
  },
];

const SLIDE_MS = 6000;

export function HeroSlider({ onAction, premiumAvailable }: { onAction: (a: HeroAction) => void; premiumAvailable: boolean }) {
  const [idx, setIdx] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [cycle, setCycle] = useState(0);
  const [visible, setVisible] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  const [still, setStill] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const scenes = useRef<(HTMLDivElement | null)[]>([]);
  const cursor = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);

  const go = useCallback(
    (to: number, d?: 1 | -1) => {
      const n = (to + SLIDES.length) % SLIDES.length;
      if (n === idx) return;
      setDir(d ?? (n > idx ? 1 : -1));
      setPrev(idx);
      setIdx(n);
      setCycle((c) => c + 1);
    },
    [idx],
  );

  // A drag offset is kept only on the scene that is leaving.
  useEffect(() => {
    scenes.current.forEach((el, i) => {
      if (i !== prev) el?.style.removeProperty("--drag");
    });
  }, [idx, prev]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    const onVis = () => setTabShown(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 });
    if (ref.current) io.observe(ref.current);
    return () => {
      mq.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", onVis);
      io.disconnect();
    };
  }, []);

  /** Mouse ring: follows the pointer, stretches with the drag, hides over buttons. */
  const ring = (e: React.PointerEvent, stretch: number) => {
    const c = cursor.current;
    const box = ref.current?.getBoundingClientRect();
    if (!c || !box || e.pointerType !== "mouse") return;
    const overControl = !drag.current?.on && !!(e.target as HTMLElement).closest("button, a");
    const extra = Math.min(stretch * 0.4, 96);
    c.style.opacity = overControl ? "0" : "1";
    c.style.width = `calc(2.75rem + ${extra}px)`;
    c.style.marginLeft = `calc(-1.375rem - ${extra / 2}px)`;
    c.style.transform = `translate3d(${e.clientX - box.left}px, ${e.clientY - box.top}px, 0)`;
  };

  const endDrag = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    ring(e, 0);
    if (!d?.on) return;
    const el = scenes.current[idx];
    el?.removeAttribute("data-dragging");
    const dx = e.clientX - d.x;
    if (!cancelled && Math.abs(dx) > 60) go(idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    else el?.style.removeProperty("--drag");
  };

  const running = visible && tabShown && !still;

  return (
    <section ref={ref} aria-roledescription="carousel" aria-label="Highlights" className="hero relative">
      <p className="sr-only" aria-live={running ? "off" : "polite"}>
        Slide {idx + 1} of {SLIDES.length}: {SLIDES[idx].label}
      </p>
      <div
        className="hero-stack hero-drag"
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("button, a")) return;
          drag.current = { x: e.clientX, y: e.clientY, on: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          let stretch = 0;
          if (d) {
            const dx = e.clientX - d.x;
            if (!d.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y)) {
              d.on = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scenes.current[idx]?.setAttribute("data-dragging", "true");
            }
            if (d.on) {
              scenes.current[idx]?.style.setProperty("--drag", `${dx * 0.35}px`);
              stretch = Math.abs(dx);
            }
          }
          ring(e, stretch);
        }}
        onPointerUp={(e) => endDrag(e)}
        onPointerCancel={(e) => endDrag(e, true)}
        onPointerLeave={() => {
          if (cursor.current) cursor.current.style.opacity = "0";
        }}
      >
        {SLIDES.map((sl, i) => {
          const state = i === idx ? (prev === null ? "idle" : dir === 1 ? "in-next" : "in-prev") : i === prev ? (dir === 1 ? "out-next" : "out-prev") : "hidden";
          const next = SLIDES[(i + 1) % SLIDES.length];
          const showCta = sl.action !== "premium" || premiumAvailable;
          return (
            <div
              key={sl.img}
              ref={(el) => {
                scenes.current[i] = el;
              }}
              className="hero-scene flex flex-col lg:block"
              data-state={state}
              inert={i !== idx}
            >
              {/* Photo */}
              <div className="relative h-[var(--media-h)] overflow-hidden pr-[var(--peek)] lg:absolute lg:inset-y-0 lg:left-0 lg:h-auto lg:w-[58%] lg:pr-0">
                <div className="hero-photo absolute inset-y-0 left-0 right-[var(--peek)] overflow-hidden lg:right-0">
                  <div className="hero-media absolute inset-0">
                    <div className={`absolute inset-0 ${i === idx && !still ? "hero-drift" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`${sl.img}-1920.webp`}
                        srcSet={`${sl.img}-960.webp 960w, ${sl.img}-1920.webp 1920w`}
                        sizes="(min-width: 1024px) 60vw, 100vw"
                        alt={sl.alt}
                        className="size-full object-cover"
                        style={{ objectPosition: sl.pos, filter: sl.filter }}
                        loading={i === 0 ? "eager" : "lazy"}
                        fetchPriority={i === 0 ? "high" : "auto"}
                        decoding="async"
                        draggable={false}
                      />
                    </div>
                  </div>
                </div>
                <div aria-hidden className="hero-light pointer-events-none absolute inset-0" />
              </div>

              {/* Text */}
              <div className="hero-copy relative z-[2] flex flex-col items-start px-5 pb-8 pt-1 sm:px-8 lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-[49%] lg:right-[calc(var(--peek)+1.5rem)] lg:justify-center lg:px-0 lg:pb-10 lg:pt-0">
                <p className="text-[0.7rem] font-bold uppercase tracking-[0.26em] text-royal-text sm:text-xs">
                  <span className="text-paper">{String(i + 1).padStart(2, "0")}</span>
                  <span className="mx-2.5 text-slate">/</span>
                  {sl.eyebrow}
                </p>
                <h2 className="mt-4 font-display text-[1.85rem] uppercase leading-[1.08] text-white min-[400px]:text-[2.15rem] sm:mt-5 sm:text-[3.2rem] lg:text-[clamp(2.3rem,3.55vw,4.3rem)]">
                  {sl.title.map((line, n) => (
                    <span key={line} className="block overflow-hidden pb-[0.08em]">
                      <span className={`hero-line block ${n ? "hero-line-2" : ""}`}>{line}</span>
                    </span>
                  ))}
                </h2>
                <span aria-hidden className="mt-4 block h-px w-full max-w-[26rem] bg-gradient-to-r from-white/25 to-transparent sm:mt-6" />
                <p className="mt-4 max-w-[26rem] text-[0.95rem] leading-relaxed text-mist sm:mt-5 sm:text-base">{sl.text}</p>
                {showCta && (
                  <button
                    type="button"
                    onClick={() => onAction(sl.action)}
                    className="group btn btn-primary pointer-events-auto mt-6 h-13 pl-6 pr-1.5 text-[0.95rem] sm:mt-8 sm:h-15 sm:pl-8 sm:pr-2 sm:text-base"
                  >
                    {sl.cta}
                    <span className="arrow-chip size-10 bg-white text-royal sm:size-11" aria-hidden>
                      <ArrowDown className="size-[1.1rem]" strokeWidth={2.5} />
                      <ArrowDown className="size-[1.1rem]" strokeWidth={2.5} />
                    </span>
                  </button>
                )}
              </div>

              {/* The next watch, peeking from the right */}
              <button
                type="button"
                onClick={() => go(i + 1, 1)}
                aria-label={`Next: ${next.title.join(" ")}`}
                className="hero-peek group/nav absolute right-0 top-0 z-[3] h-[var(--media-h)] w-[var(--peek)] overflow-hidden text-left lg:h-full"
              >
                <span aria-hidden className="peek-bg absolute inset-0" />
                <span
                  aria-hidden
                  className="peek-dial absolute left-[4%] top-1/2 block aspect-square w-[220%] -translate-y-1/2 overflow-hidden rounded-full shadow-[0_40px_80px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/25 lg:left-[18%] lg:w-[116%]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${next.img}-dial.webp`} alt="" className="size-full object-cover" style={{ filter: next.filter }} draggable={false} loading="lazy" />
                </span>
                <span aria-hidden className="absolute left-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center text-white sm:left-3 lg:left-5 lg:size-10">
                  <ChevronLeft className="nudge nudge-left size-5 lg:size-6" />
                </span>
                <span aria-hidden className="absolute bottom-7 left-5 hidden lg:block">
                  <span className="block text-[0.65rem] font-bold uppercase tracking-[0.24em] text-white/70">Next</span>
                  <span className="mt-1 block text-sm font-extrabold text-white">{next.label}</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <span ref={cursor} aria-hidden className="hero-cursor" />

      {/* Dots and arrows */}
      <div className="relative z-[4] flex items-center justify-between gap-4 px-3 sm:px-6 lg:pointer-events-none lg:absolute lg:bottom-5 lg:left-0 lg:right-[var(--peek)] lg:px-8 xl:px-14">
        <ol className="flex items-center gap-0.5 lg:pointer-events-auto">
          {SLIDES.map((sl, i) => (
            <li key={sl.img}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}: ${sl.label}`}
                aria-current={i === idx}
                className="group grid size-9 place-items-center rounded-full"
              >
                {i === idx ? (
                  <svg viewBox="0 0 24 24" className="bump size-7 -rotate-90" aria-hidden>
                    <circle cx="12" cy="12" r="9" fill="none" stroke="rgb(255 255 255 / 0.18)" strokeWidth="1.75" />
                    <circle
                      key={cycle}
                      cx="12"
                      cy="12"
                      r="9"
                      fill="none"
                      stroke="#6b97f7"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      pathLength={100}
                      className={still ? undefined : "hero-ring"}
                      style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: running ? "running" : "paused" }}
                      onAnimationEnd={() => go(idx + 1, 1)}
                    />
                    <circle cx="12" cy="12" r="3" fill="#fff" />
                  </svg>
                ) : (
                  <span className="block size-2 rounded-full bg-white/30 transition-[transform,background-color] duration-300 group-hover:scale-150 group-hover:bg-white/80" />
                )}
              </button>
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-2 lg:pointer-events-auto">
          <button type="button" onClick={() => go(idx - 1, -1)} aria-label="Previous slide" className="group/nav btn btn-ghost size-11 sm:size-12">
            <ChevronLeft className="nudge nudge-left size-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go(idx + 1, 1)} aria-label="Next slide" className="group/nav btn btn-ghost size-11 sm:size-12">
            <ChevronRight className="nudge nudge-right size-5" aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}
