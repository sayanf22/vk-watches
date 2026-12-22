import { AccessGate } from "@/components/gate/AccessGate";
import { GateArt } from "@/components/gate/GateArt";
import { Wordmark } from "@/components/brand/Logo";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-static";

export default function AccessPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-ink">
      <GateArt />

      <header className="shell relative z-10 flex items-center justify-center pt-8 sm:pt-10">
        <Wordmark className="w-44 sm:w-56" />
      </header>

      <main className="shell relative z-10 flex flex-1 items-center justify-center py-8 sm:py-12">
        <div className="w-full max-w-[32rem]">
          <AccessGate />
        </div>
      </main>

      <SiteFooter contact={false} />
    </div>
  );
}
