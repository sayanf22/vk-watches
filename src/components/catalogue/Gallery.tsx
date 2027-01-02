"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductPhoto as Photo } from "@/lib/types";
import { ProductPhoto } from "./ProductPhoto";

const EASE = "cubic-bezier(.2,.7,.2,1)";

/** Product photo gallery: arrows, swipe, thumbnails. Photos fill a square frame. */
export function Gallery({ photos, dim }: { photos: Photo[]; dim: boolean }) {
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const curRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);
  const many = photos.length > 1;

  function go(next: number, d: 1 | -1) {
    const n = (next + photos.length) % photos.length;
    if (n === index) return;
    setPrev(index);
    setDir(d);
    setIndex(n);
  }

  useEffect(() => {
    if (prev === null) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduce ? 1 : 420;
    curRef.current?.animate(
      [
        { transform: `translateX(${dir * 18}%) scale(1.04)`, opacity: 0 },
        { transform: "translateX(0) scale(1)", opacity: 1 },
      ],
      { duration: ms, easing: EASE },
    );
    const out = prevRef.current?.animate(
      [
        { transform: "translateX(0) scale(1)", opacity: 1 },
        { transform: `translateX(${dir * -10}%) scale(0.97)`, opacity: 0 },
      ],
      { duration: ms, easing: EASE, fill: "forwards" },
    );
    if (out) out.onfinish = () => setPrev(null);
    else setPrev(null);
  }, [index, prev, dir]);

  return (
    <div className="flex flex-col gap-3">
      <div
        data-gallery-frame
        className="relative aspect-square w-full overflow-hidden rounded-[1.5rem] bg-ink-3 shadow-[0_50px_100px_-30px_rgba(0,0,0,0.85)] ring-1 ring-white/10 lg:rounded-[1.75rem]"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => (startX.current = e.clientX)}
        onPointerUp={(e) => {
          if (startX.current === null || !many) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        }}
      >
        {prev !== null && (
          <div ref={prevRef} className="absolute inset-0">
            <ProductPhoto photo={photos[prev]} dim={dim} className="size-full" eager />
          </div>
        )}
        <div ref={curRef} key={index} className="absolute inset-0">
          <ProductPhoto photo={photos[index]} dim={dim} className="size-full" eager />
        </div>

        {many && (
          <>
            <ArrowButton side="left" onClick={() => go(index - 1, -1)} />
            <ArrowButton side="right" onClick={() => go(index + 1, 1)} />
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-ink/75 px-3 py-1 text-xs font-bold text-white lg:backdrop-blur-sm">
              {index + 1} / {photos.length}
            </span>
          </>
        )}
      </div>

      {many && (
        <div data-stage-fade className="no-scrollbar -m-1 flex justify-center gap-2.5 overflow-x-auto p-1" role="tablist" aria-label="Photos">
          {photos.map((ph, i) => (
            <button
              key={ph.src}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Show photo ${i + 1}`}
              onClick={() => go(i, i > index ? 1 : -1)}
              className={`size-14 shrink-0 overflow-hidden rounded-xl ring-2 transition-[transform,opacity,box-shadow] duration-300 active:scale-90 sm:size-18 ${
                i === index ? "-translate-y-0.5 ring-white" : "opacity-55 ring-transparent hover:opacity-100"
              }`}
            >
              <ProductPhoto photo={ph} className="size-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ArrowButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Previous photo" : "Next photo"}
      className={`group/arrow absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-ink/65 text-white ring-1 ring-white/20 lg:backdrop-blur-md transition-[background-color,scale] duration-300 hover:bg-royal active:scale-90 ${
        side === "left" ? "left-3" : "right-3"
      }`}
    >
      <Icon
        className={`size-5 transition-transform duration-200 ${
          side === "left" ? "group-active/arrow:-translate-x-1" : "group-active/arrow:translate-x-1"
        }`}
        aria-hidden
      />
    </button>
  );
}
