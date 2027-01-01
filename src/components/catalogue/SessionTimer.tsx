"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

/** Time left in the 2-hour session. Calls onExpire once when it reaches zero. */
export function SessionTimer({ expiresAt, onExpire }: { expiresAt: number; onExpire: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, expiresAt - now);
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
  }, [left, onExpire]);

  const mins = Math.ceil(left / 60_000);
  const text = mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m` : `${mins} min`;
  const low = mins <= 10;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold sm:text-sm ${
        low ? "bg-royal text-white" : "bg-ink-3 text-mist"
      }`}
      title="Your session ends automatically"
    >
      <Clock className="size-4" aria-hidden />
      <span>
        <span className="sr-only">Session ends in </span>
        {text}
        <span className="hidden sm:inline"> left</span>
      </span>
    </span>
  );
}
