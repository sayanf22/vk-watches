import { AccessGate } from "@/components/gate/AccessGate";
import { GateArt } from "@/components/gate/GateArt";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-static";

export default function AccessPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink">
      <GateArt />

      <header className="shell relative z-10 flex items-center justify-between pt-6 sm:pt-8">
        <Wordmark className="w-40 sm:w-52" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-mist">
          Private
        </span>
      </header>

      <main className="shell relative z-10 grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1fr_minmax(0,32rem)] lg:gap-16 lg:py-16">
        <section className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-sky">Estd 2002</p>
          <h1 className="mt-4 font-display text-[1.75rem] leading-[1.25] text-paper sm:text-4xl lg:text-5xl">
            The VK Watches
            <br />
            catalogue
          </h1>
          <p className="mt-5 max-w-md text-base text-mist sm:text-lg">
            Members only. Enter your access code to browse the collection.
          </p>
          <ol className="mt-8 hidden gap-3 text-sm text-mist sm:flex sm:flex-wrap">
            {["Enter your code", "Add name & mobile", "Get approved"].map((t, i) => (
              <li
                key={t}
                className="flex items-center gap-2.5 rounded-full border border-line-dark bg-ink/70 py-2 pl-2 pr-4 font-semibold"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-ink-3 text-xs font-bold text-paper">
                  {i + 1}
                </span>
                {t}
              </li>
            ))}
          </ol>
        </section>

        <AccessGate />
      </main>

      <SiteFooter />
    </div>
  );
}
