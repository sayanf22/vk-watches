"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import Link from "next/link";

/** Shown when a page crashes while running in the browser. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-1 items-center justify-center bg-paper px-4 py-10 text-ink">
      <div role="alert" className="w-full max-w-md rounded-[1.5rem] border border-line bg-white px-6 py-10 text-center">
        <h1 className="text-xl font-extrabold">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate">Try again. If it keeps happening, go to the start page.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-bold text-paper hover:bg-ink-3"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border border-line bg-white px-5 text-sm font-bold text-ink hover:bg-paper"
          >
            Go to the start page
          </Link>
        </div>
      </div>
    </div>
  );
}
