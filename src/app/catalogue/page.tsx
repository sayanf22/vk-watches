"use client";

// Placeholder until step 2 (catalogue) is built.
import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { endCustomerSession, serverSessionSnapshot, sessionSnapshot, subscribeSession } from "@/lib/access";
import type { CustomerSession } from "@/lib/types";
import { Wordmark } from "@/components/brand/Logo";

export default function CataloguePlaceholder() {
  const router = useRouter();
  const raw = useSyncExternalStore<string | null | undefined>(subscribeSession, sessionSnapshot, serverSessionSnapshot);

  useEffect(() => {
    if (raw === null) router.replace("/");
  }, [raw, router]);

  if (!raw) return null;
  const session = JSON.parse(raw) as CustomerSession;
  return (
    <main className="shell flex min-h-dvh flex-col items-center justify-center gap-6 text-center">
      <Wordmark className="w-56" />
      <p className="text-lg text-mist">Welcome, {session.name}. The catalogue is the next step.</p>
      <button
        onClick={() => {
          endCustomerSession();
          router.replace("/");
        }}
        className="rounded-full border border-line-dark px-6 py-3 font-semibold"
      >
        Log out
      </button>
    </main>
  );
}
