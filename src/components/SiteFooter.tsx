"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useSettings } from "@/lib/admin/db";
import { formatPhone, telHref } from "@/lib/settings";

export function SiteFooter({ tone = "dark", contact = true }: { tone?: "dark" | "light"; contact?: boolean }) {
  const s = useSettings();
  const muted = tone === "dark" ? "text-mist" : "text-slate";
  const strong = tone === "dark" ? "text-paper" : "text-ink";
  const chip =
    tone === "dark"
      ? "border-line-dark bg-ink-2 hover:border-mist/40"
      : "border-line bg-white hover:border-slate/40";

  return (
    <footer className={`shell relative z-10 pb-6 pt-8 text-sm ${muted}`}>
      <div className={`flex flex-col gap-5 sm:flex-row sm:items-center ${contact ? "sm:justify-between" : "sm:justify-center"}`}>
        {contact && <div className="flex flex-wrap gap-2">
          <a
            href={telHref(s.phone)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 font-semibold transition-colors ${chip} ${strong}`}
          >
            <Phone className="size-4" aria-hidden />
            {formatPhone(s.phone)}
          </a>
          <a
            href={s.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 font-semibold transition-colors ${chip} ${strong}`}
          >
            <MessageCircle className="size-4" aria-hidden />
            WhatsApp
          </a>
        </div>}
        <div className={`flex flex-col gap-1 text-center ${contact ? "sm:items-end sm:text-right" : ""}`}>
          <span>© {new Date().getFullYear()} {s.businessName}. All rights reserved.</span>
          <span>
            Made by{" "}
            <a
              href="https://whycreatives.in"
              target="_blank"
              rel="noopener noreferrer"
              className={`font-bold underline-offset-4 hover:underline ${strong}`}
            >
              whycreatives.in
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
