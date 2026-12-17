"use client";

import Link from "next/link";
import { ArrowRight, Eye, Play } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { ROLE_LABEL } from "@/lib/admin/db";
import { CUSTOMER_STEPS, HelpSteps } from "@/components/catalogue/HowItWorks";
import { DemoPlayer } from "@/components/demo/DemoPlayer";
import { customerDemo, demoFor } from "@/components/demo/scripts";
import { HELP, HELP_ORDER } from "../help";
import { ADMIN_BASE } from "../nav";
import { OPEN_GUIDE_EVENT } from "../Guide";
import { Button, Card, HelpBox, PageHeader } from "../ui";


export function HelpPage() {
  const me = useAdminSession();
  if (!me) return null;
  const order = HELP_ORDER[me.role];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Help"
        description={`Everything you can do in the ${ROLE_LABEL[me.role]} panel, page by page. Every page also has a "How this page works" button at the top.`}
        actions={
          <Button onClick={() => window.dispatchEvent(new Event(OPEN_GUIDE_EVENT))}>
            <Play className="size-4" aria-hidden /> Play the short guide
          </Button>
        }
      />

      <Card className="p-5">
        <h2 className="text-base font-extrabold">Jump to a page</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {order.map((k) => (
            <a key={k} href={`#help-${k}`} className="rounded-full border border-line bg-paper px-4 py-2 text-sm font-bold hover:border-slate/50">
              {HELP[k].title}
            </a>
          ))}
          {me.role === "super" && (
            <a href="#help-customers" className="rounded-full border border-line bg-paper px-4 py-2 text-sm font-bold hover:border-slate/50">
              What customers see
            </a>
          )}
        </div>
      </Card>

      {order.map((k) => (
        <div key={k} id={`help-${k}`} className="scroll-mt-24">
          <HelpBox help={HELP[k]} demo={demoFor(k, me.role)} />
          <Link href={`${ADMIN_BASE}/${k}`} className="mt-2 inline-flex items-center gap-1.5 px-2 text-sm font-bold text-ink underline-offset-4 hover:underline">
            Open {HELP[k].title} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      ))}

      {me.role === "super" && (
        <section id="help-customers" className="scroll-mt-24 rounded-[1.5rem] bg-ink p-5 text-paper sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky">Customer side</p>
          <h2 className="mt-1 text-lg font-extrabold">What customers see and do</h2>
          <p className="mt-1 max-w-3xl text-sm text-mist">
            This is the guide customers get in the catalogue. Their WhatsApp messages reach the enquiry number set in Settings.
          </p>
          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div>
              <DemoPlayer demo={customerDemo} autoplay={false} />
            </div>
            <HelpSteps steps={CUSTOMER_STEPS} />
          </div>
          <Link href="/catalogue" className="mt-4 inline-flex items-center gap-2 rounded-full bg-paper px-5 py-3 text-sm font-bold text-ink">
            <Eye className="size-4" aria-hidden /> Preview the catalogue
          </Link>
        </section>
      )}
    </div>
  );
}
