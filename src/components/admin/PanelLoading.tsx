"use client";

import { RotateCw } from "lucide-react";
import { Wordmark } from "@/components/brand/Logo";
import { Button, Card } from "./ui";

/** While the panel's first data load is pending: a title bar and card placeholders. */
export function PanelLoading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
        <p className="text-base font-bold text-ink">Loading your data…</p>
      </div>
      <div aria-hidden className="h-9 w-56 max-w-full animate-pulse rounded-xl bg-line" />
      <div aria-hidden className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-[1.5rem] border border-line bg-white p-5">
            <div className="h-3 w-24 animate-pulse rounded-full bg-line" />
            <div className="mt-4 h-7 w-32 animate-pulse rounded-lg bg-line" />
            <div className="mt-3 h-3 w-40 max-w-full animate-pulse rounded-full bg-line" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The first data load failed (offline, server error). */
export function PanelLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="px-6 py-12 text-center">
      <div role="alert">
        <p className="text-lg font-extrabold text-ink">Couldn&apos;t load your data</p>
        <p className="mt-1 text-sm text-slate">Check the internet and try again.</p>
      </div>
      <Button className="mt-5" onClick={onRetry}>
        <RotateCw className="size-4" aria-hidden /> Try again
      </Button>
    </Card>
  );
}

/** Full screen while the sign-in state is being checked. */
export function ShellLoading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-paper px-6">
      <Wordmark tone="dark" className="w-40" />
      <span aria-hidden className="size-6 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
