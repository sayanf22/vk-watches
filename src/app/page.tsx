import { AccessGate } from "@/components/gate/AccessGate";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-static";

/** Access page: only the logo and the access code box. Large screens add a photo panel on the right. */
export default function AccessPage() {
  return (
    <div className="vk-customer relative isolate min-h-dvh overflow-x-clip bg-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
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
        <div className="gate-panel sticky top-4 h-[calc(100dvh-2rem)] overflow-hidden rounded-[2rem] rounded-l-[clamp(8rem,16vw,15rem)] bg-ink-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/hero/hero-1-1920.webp"
            srcSet="/hero/hero-1-960.webp 960w, /hero/hero-1-1920.webp 1920w"
            sizes="55vw"
            alt=""
            className="gate-photo size-full object-cover"
            style={{ objectPosition: "50% 50%" }}
            fetchPriority="high"
            draggable={false}
          />

        </div>
      </div>
    </div>
  );
}
