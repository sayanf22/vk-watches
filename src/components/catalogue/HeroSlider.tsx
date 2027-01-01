"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";

/**
 * Catalogue hero: three photo slides on a steady 6 s timer.
 * The active number's bar is the timer; the slide changes when its CSS animation ends.
 * Waits (keeping progress) only while the hero is off screen or the tab is hidden.
 * No auto-advance with reduced motion. Never pauses on hover.
 */
export type HeroAction = "collection" | "brands" | "premium";

interface Slide {
  img: string;
  alt: string;
  /** Where the watch sits in the photo, so it stays visible when cropped. */
  pos: string;
  label: string;
  eyebrow: string;
  title: string[];
  text: string;
  cta: string;
  action: HeroAction;
}

const SLIDES: Slide[] = [
  {
    img: "/hero/hero-1",
    alt: "A steel watch resting on dark stone",
    pos: "54% 50%",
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
    pos: "72% 62%",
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
    pos: "58% 55%",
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

  const running = visible && tabShown && !still;
  const next = SLIDES[(idx + 1) % SLIDES.length];
  const s = SLIDES[idx];
  const showCta = s.action !== "premium" || premiumAvailable;

  return (
    <section ref={ref} aria-roledescription="carousel" aria-label="Highlights" className="shell pt-3 sm:pt-5">
      <div className="hero-frame relative isolate overflow-hidden rounded-[1.75rem] bg-ink-3 sm:rounded-[2.25rem]">
        {/* Photos */}
        <div className="hero-photos absolute inset-x-0 top-0 h-[19rem] sm:h-[24rem] lg:inset-y-0 lg:left-[30%] lg:h-auto xl:left-[18%]">
          {SLIDES.map((sl, i) => {
            const state = i === idx ? (prev === null ? "idle" : dir === 1 ? "in-next" : "in-prev") : i === prev ? (dir === 1 ? "out-next" : "out-prev") : "hidden";
            return (
              <div key={`${sl.img}-${i === idx ? cycle : "x"}`} className="hero-slide absolute inset-0" data-state={state} aria-hidden={i !== idx}>
                <div className={`absolute inset-0 ${i === idx && !still ? "hero-drift" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${sl.img}-1920.webp`}
                    srcSet={`${sl.img}-960.webp 960w, ${sl.img}-1920.webp 1920w`}
                    sizes="(min-width: 1024px) 66vw, 100vw"
                    alt={sl.alt}
                    className="size-full object-cover"
                    style={{ objectPosition: sl.pos }}
                    loading={i === 0 ? "eager" : "lazy"}
                    fetchPriority={i === 0 ? "high" : "auto"}
                    decoding="async"
                    draggable={false}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Next slide preview (desktop) */}
        <button
          type="button"
          onClick={() => go(idx + 1, 1)}
          aria-label={`Next: ${next.title.join(" ")}`}
          className="group absolute bottom-6 right-6 z-10 hidden items-center gap-3 rounded-2xl border border-white/15 bg-ink/70 p-2 pr-4 text-left backdrop-blur-md transition-colors hover:border-royal lg:flex"
        >
          <span className="relative size-16 overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={next.img} src={`${next.img}-960.webp`} alt="" className="hero-thumb size-full object-cover" style={{ objectPosition: next.pos }} draggable={false} />
          </span>
          <span>
            <span className="block text-[0.65rem] font-bold uppercase tracking-[0.18em] text-mist">Next</span>
            <span className="block text-sm font-bold text-paper">{next.title.join(" ")}</span>
          </span>
          <ArrowRight className="size-4 text-mist transition-transform group-hover:translate-x-0.5 group-hover:text-paper" aria-hidden />
        </button>

        {/* Text panel: curved solid panel over the photo, like the brand artwork */}
        <div className="hero-panel relative z-[5] mt-[17rem] flex flex-col rounded-t-[1.75rem] bg-ink px-5 pb-5 pt-6 sm:mt-[21.5rem] sm:rounded-t-[2.25rem] sm:px-8 sm:pb-7 sm:pt-8 lg:mt-0 lg:min-h-[clamp(34rem,74vh,46rem)] lg:w-[48%] lg:rounded-r-[clamp(10rem,22vw,23rem)] lg:rounded-tl-none lg:px-10 lg:py-12 xl:px-14 2xl:px-16">
          <div key={`t-${cycle}`} aria-live="polite" className="flex flex-1 flex-col">
            <p className="hero-fade text-[0.7rem] font-bold uppercase tracking-[0.22em] text-royal-text sm:text-xs">
              <span className="text-paper">{String(idx + 1).padStart(2, "0")}</span>
              <span className="mx-2 text-slate">/</span>
              {s.eyebrow}
            </p>
            <h2 className="mt-4 font-display text-[1.7rem] uppercase leading-[1.1] text-paper min-[400px]:text-[1.95rem] sm:mt-5 sm:text-[2.8rem] lg:mt-auto lg:text-[clamp(2.2rem,3.3vw,3.9rem)]">
              {s.title.map((line, i) => (
                <span key={line} className="block overflow-hidden pb-[0.08em]">
                  <span className="hero-line block" style={{ animationDelay: `${120 + i * 90}ms` }}>
                    {line}
                  </span>
                </span>
              ))}
            </h2>
            <p className="hero-fade mt-3 max-w-[26rem] text-[0.95rem] leading-relaxed text-mist sm:mt-4 sm:text-base" style={{ animationDelay: "320ms" }}>
              {s.text}
            </p>
            <div className="hero-fade mt-5 flex flex-wrap items-center gap-3 sm:mt-7" style={{ animationDelay: "400ms" }}>
              {showCta && (
                <button
                  type="button"
                  onClick={() => onAction(s.action)}
                  className="group inline-flex h-12 items-center gap-2.5 rounded-full pl-6 pr-2 text-[0.95rem] font-bold transition-colors bg-royal text-white shadow-[0_16px_40px_-16px_rgba(36,86,224,0.95)] hover:bg-royal-deep sm:h-14 sm:text-base"
                >
                  {s.cta}
                  <span className="flex size-8 items-center justify-center rounded-full bg-white text-royal transition-transform group-hover:translate-y-0.5 sm:size-10">
                    <ArrowDown className="size-4" aria-hidden />
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Slide numbers: the active bar is the timer */}
          <div className="mt-7 flex items-end gap-3 sm:mt-10 lg:mt-12">
            <ol className="flex flex-1 gap-2 sm:gap-4">
              {SLIDES.map((sl, i) => (
                <li key={sl.img} className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Show slide ${i + 1}: ${sl.label}`}
                    aria-current={i === idx}
                    className="group w-full pb-1 text-left"
                  >
                    <span className={`flex items-baseline gap-2 text-xs font-bold transition-colors sm:text-sm ${i === idx ? "text-paper" : "text-slate group-hover:text-mist"}`}>
                      <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                      <span className="hidden truncate font-semibold sm:inline lg:hidden xl:inline">{sl.label}</span>
                    </span>
                    <span className="mt-2 block h-[3px] overflow-hidden rounded-full bg-line-dark">
                      {i === idx && (
                        <span
                          key={cycle}
                          className={`block h-full rounded-full bg-royal ${still ? "w-full" : "hero-progress"}`}
                          style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: running ? "running" : "paused" }}
                          onAnimationEnd={() => go(idx + 1, 1)}
                        />
                      )}
                      {i < idx && <span className="block h-full w-full rounded-full bg-mist/40" />}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex shrink-0 gap-2">
              <ArrowButton label="Previous slide" onClick={() => go(idx - 1, -1)}>
                <ArrowLeft className="hero-arrow-icon size-[1.1rem]" aria-hidden />
              </ArrowButton>
              <ArrowButton label="Next slide" onClick={() => go(idx + 1, 1)}>
                <ArrowRight className="hero-arrow-icon size-[1.1rem]" aria-hidden />
              </ArrowButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ArrowButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="hero-arrow flex size-10 items-center justify-center rounded-full border border-line-dark text-paper transition-colors hover:border-royal hover:bg-royal hover:text-white sm:size-12"
    >
      {children}
    </button>
  );
}
