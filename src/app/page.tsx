import { AccessGate } from "@/components/gate/AccessGate";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import type { Viewport } from "next";

export const dynamic = "force-static";
export const viewport: Viewport = { themeColor: "#000000" };

/** Access page: only the logo and the access code box. Large screens add a photo panel on the right. */
export default function AccessPage() {
  return (
    <div className="vk-customer vk-page min-h-dvh overflow-x-clip bg-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-h-dvh flex-col">
        <header className="shell relative z-10 flex items-center justify-center pt-8 sm:pt-10 lg:justify-start lg:px-14 xl:px-20">
          <Wordmark className="gate-rise w-44 sm:w-56" />
        </header>

        <main className="shell relative z-10 flex flex-1 items-center justify-center py-8 sm:py-12 lg:px-14 xl:px-20">
          <div className="gate-rise w-full max-w-[32rem]" style={{ animationDelay: "120ms" }}>
            <AccessGate />
          </div>
        </main>

        <SiteFooter contact={false} />
      </div>

      <div aria-hidden className="relative hidden p-4 lg:block">
        <div className="gate-panel sticky top-4 h-[calc(100dvh-2rem)] overflow-hidden rounded-[2rem] rounded-l-[clamp(8rem,16vw,15rem)] bg-ink-2 ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero/hero-1-1920.webp"
            srcSet="/hero/hero-1-960.webp 960w, /hero/hero-1-1920.webp 1920w"
            sizes="55vw"
            alt=""
            className="gate-photo size-full object-cover"
            style={{ objectPosition: "50% 50%", filter: "brightness(1.15) contrast(1.08)" }}
            fetchPriority="high"
            draggable={false}
          />
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_60%_75%,rgba(36,86,224,0.5),transparent_70%)] mix-blend-screen" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

        </div>
      </div>
    </div>
  );
}
