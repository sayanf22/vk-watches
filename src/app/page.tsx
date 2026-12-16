import { AccessGate } from "@/components/gate/AccessGate";
import { GateArt } from "@/components/gate/GateArt";
import { GateHelp } from "@/components/gate/GateHelp";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-static";

export default function AccessPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-ink">
      <GateArt />

      <header className="shell relative z-10 flex items-center justify-between pt-6 sm:pt-8">
        <Wordmark className="w-40 sm:w-52" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-mist">
          Private
        </span>
      </header>

      <main className="shell relative z-10 grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1fr_minmax(0,32rem)] lg:gap-16 lg:py-16">
        <section className="order-2 max-w-2xl lg:order-1">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-sky">Estd 2002</p>
          <h1 className="mt-4 font-display text-[1.75rem] leading-[1.25] text-paper sm:text-4xl lg:text-5xl">
            The VK Watches
            <br />
            catalogue
          </h1>
          <p className="mt-5 max-w-md text-base text-mist sm:text-lg">
            Members only. Enter your access code to browse the collection.
          </p>
          <GateHelp />
        </section>

        <div className="order-1 lg:order-2">
          <AccessGate />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
