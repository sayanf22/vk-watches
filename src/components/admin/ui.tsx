"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, CircleHelp, Lightbulb, Minus, Plus, Search, X } from "lucide-react";
import { useAdminSession } from "@/lib/admin/auth";
import { DemoPlayer, type AnyDemo } from "@/components/demo/DemoPlayer";
import { demoFor } from "@/components/demo/scripts";
import { helpForPath, type PageHelpContent } from "./help";

/* ---------- buttons ---------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dangerSolid" | "accent";
const VARIANT: Record<Variant, string> = {
  dangerSolid: "bg-[#b3261e] text-white hover:bg-[#931f18] disabled:bg-mist",
  primary: "bg-ink text-paper hover:bg-ink-3 disabled:bg-mist",
  accent: "bg-sky text-ink hover:bg-[#8cbaff] disabled:bg-mist",
  secondary: "border border-line bg-white text-ink hover:border-slate/50 disabled:text-mist",
  ghost: "text-ink hover:bg-ink/5 disabled:text-mist",
  danger: "border border-[#f3c9c4] bg-white text-[#b3261e] hover:bg-[#fdf0ef] disabled:text-mist",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  const sz = size === "sm" ? "h-9 px-3.5 text-sm" : size === "lg" ? "h-13 px-6 text-base" : "h-11 px-5 text-sm";
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:cursor-not-allowed ${sz} ${VARIANT[variant]} ${className}`}
    />
  );
}

/** Tap once, then tap again within 3 seconds to confirm. No popups. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmText = "Tap again to confirm",
  ...rest
}: Omit<React.ComponentProps<typeof Button>, "onClick"> & { onConfirm: () => void; confirmText?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      {...rest}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmText : children}
    </Button>
  );
}

/* ---------- layout ---------- */

export function PageHeader({
  title,
  description,
  actions,
  helpKey,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /** Help to show instead of the page's own (e.g. "money-stats" for a Money Manager tab). */
  helpKey?: string;
}) {
  const path = usePathname();
  const help = helpForPath(path, helpKey);
  const me = useAdminSession();
  const slug = helpKey ?? path.split("/").filter(Boolean)[1] ?? "home";
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-slate sm:text-base">{description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {help && (
            <Button variant="secondary" aria-expanded={open} aria-controls="page-help" onClick={() => setOpen(!open)}>
              <CircleHelp className="size-4" aria-hidden /> {open ? "Hide help" : "How this page works"}
            </Button>
          )}
          {actions}
        </div>
      </div>
      {help && open && (
        <HelpBox key={slug} id="page-help" help={help} demo={me ? demoFor(slug, me.role) : null} autoplay onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

export function HelpBox({
  id,
  help,
  demo,
  autoplay = false,
  onClose,
}: {
  id?: string;
  help: PageHelpContent;
  demo?: AnyDemo | null;
  autoplay?: boolean;
  onClose?: () => void;
}) {
  return (
    <section id={id} className="animate-rise rounded-[1.5rem] border border-[#cfe0ff] bg-[#eef4ff] p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#2b5fb3]">How it works</p>
          <h2 className="mt-1 text-lg font-extrabold text-ink">{help.title}</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate">{help.summary}</p>
        </div>
        {onClose && (
          <button type="button" aria-label="Close help" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className={`mt-4 grid gap-4 ${demo ? "xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
        {demo && (
          <div>
            <DemoPlayer demo={demo} autoplay={autoplay} />
            <p className="mt-2 px-1 text-xs font-semibold text-slate">Tap the video to pause. Use the arrows to go step by step.</p>
          </div>
        )}
        <HelpSteps help={help} />
      </div>
    </section>
  );
}

function HelpSteps({ help }: { help: PageHelpContent }) {
  return (
    <div>
      <ol className="grid gap-2">
        {help.steps.map((s, i) => (
          <li key={s} className="flex gap-3 rounded-2xl bg-white p-3.5 text-sm text-ink">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-extrabold text-paper">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      {help.tips && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {help.tips.map((t) => (
            <li key={t} className="flex gap-2 text-sm font-semibold text-[#2b5fb3]">
              <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden /> {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <section className={`rounded-[1.5rem] border border-line bg-white ${className}`}>{children}</section>;
}

export function CardHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
      <h2 className="text-base font-extrabold text-ink">{title}</h2>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "plain",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "plain" | "dark" | "accent";
}) {
  const box =
    tone === "dark" ? "bg-ink text-paper border-ink" : tone === "accent" ? "bg-sky text-ink border-sky" : "bg-white text-ink border-line";
  const sub = tone === "dark" ? "text-mist" : tone === "accent" ? "text-ink/70" : "text-slate";
  return (
    <div className={`min-w-0 rounded-[1.25rem] border p-3.5 sm:rounded-[1.5rem] sm:p-5 ${box}`}>
      <p className={`text-[0.7rem] font-bold uppercase tracking-[0.1em] sm:text-xs sm:tracking-[0.12em] ${sub}`}>{label}</p>
      <p className="mt-1 whitespace-nowrap text-xl font-extrabold tracking-tight sm:mt-2 sm:text-3xl">{value}</p>
      {hint && <p className={`mt-0.5 truncate text-xs font-semibold sm:mt-1 sm:text-sm ${sub}`}>{hint}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-base font-bold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-slate">{children}</div>}
    </div>
  );
}

export function Badge({
  tone = "plain",
  children,
}: {
  tone?: "plain" | "dark" | "accent" | "ok" | "warn" | "bad";
  children: React.ReactNode;
}) {
  const t = {
    plain: "bg-paper text-ink border-line",
    dark: "bg-ink text-paper border-ink",
    accent: "bg-[#e3eeff] text-[#0f2a52] border-[#cfe0ff]",
    ok: "bg-[#e6f6ee] text-[#14532d] border-[#c9ecd9]",
    warn: "bg-[#fff4e0] text-[#7a4b00] border-[#ffe2ad]",
    bad: "bg-[#fdecea] text-[#8c1d18] border-[#f6cdc9]",
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${t}`}>
      {children}
    </span>
  );
}

/* ---------- form fields ---------- */

export const inputCls =
  "h-12 w-full rounded-xl border border-line bg-white px-4 text-base text-ink placeholder:text-slate/70 focus:border-ink focus:outline-none disabled:bg-paper disabled:text-slate";

export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span>
      {children}
      {error ? (
        <span className="mt-1.5 block text-sm font-semibold text-[#b3261e]">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs font-semibold text-slate">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}

export function Select({ className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={`relative block ${className}`}>
      <select {...props} className={`${inputCls} cursor-pointer appearance-none pr-11`} />
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4.5 -translate-y-1/2 text-slate" aria-hidden />
    </span>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`min-h-24 w-full rounded-xl border border-line bg-white px-4 py-3 text-base text-ink placeholder:text-slate/70 focus:border-ink focus:outline-none ${props.className ?? ""}`}
    />
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl py-2 text-left"
    >
      <span>
        <span className="block text-sm font-bold text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-xs font-semibold text-slate">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-ink" : "bg-line"}`}>
        <span
          className={`absolute top-1 size-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`}
        />
      </span>
    </button>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-slate" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 60))}
        placeholder={placeholder}
        className={`${inputCls} rounded-full pl-11 [&::-webkit-search-cancel-button]:hidden`}
      />
    </label>
  );
}

/** Segmented control, e.g. Today / 7 days / All. */
export function Segments<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
            value === o.value ? "bg-ink text-paper" : "text-ink hover:bg-paper"
          }`}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={`text-xs ${value === o.value ? "text-mist" : "text-slate"}`}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ---------- modal ---------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  flush = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "md" | "lg" | "full";
  /** No padding around the body, so the content can scroll in its own panes. */
  flush?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const full = size === "full";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className={`admin-dialog m-0 mt-auto w-full max-w-none overflow-hidden bg-white p-0 text-ink backdrop:bg-ink/60 sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-[1.75rem] ${
        full ? "h-dvh max-h-none sm:h-[92dvh] sm:max-w-6xl" : "max-h-[94dvh] rounded-t-[1.5rem] sm:rounded-t-[1.75rem]"
      } ${size === "lg" ? "sm:max-w-3xl" : size === "md" ? "sm:max-w-lg" : ""}`}
    >
      {open && (
        <div className={`flex flex-col ${full ? "h-full" : "max-h-[94dvh]"}`}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5 sm:py-4">
            <h2 className="min-w-0 truncate text-base font-extrabold sm:text-lg">{title}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink hover:bg-line sm:size-10"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className={`min-h-0 flex-1 ${flush ? "overflow-hidden" : "overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5"}`}>{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 sm:px-5 sm:py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
/* ---------- toast ---------- */

const TOAST = "vk:toast";
export function toast(message: string, tone: "ok" | "bad" = "ok") {
  window.dispatchEvent(new CustomEvent(TOAST, { detail: { message, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; message: string; tone: "ok" | "bad" }[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { message, tone } = (e as CustomEvent).detail;
      const id = ++n;
      setItems((x) => [...x.slice(-2), { id, message, tone }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
    };
    window.addEventListener(TOAST, on);
    return () => window.removeEventListener(TOAST, on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={`animate-rise rounded-full px-5 py-3 text-sm font-bold shadow-lg ${
            t.tone === "ok" ? "bg-ink text-paper" : "bg-[#b3261e] text-white"
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

/* ---------- misc ---------- */

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function Thumb({ src, className = "" }: { src?: string; className?: string }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded-xl bg-paper ${className}`}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      )}
    </span>
  );
}

/** Small table wrapper that scrolls sideways on phones instead of breaking the page. */
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}
export const thCls = "whitespace-nowrap px-5 py-3 text-left text-xs font-bold uppercase tracking-[0.1em] text-slate";
export const tdCls = "px-5 py-3.5 align-middle text-sm";

/** Opens a form when the page is reached with ?new=1 (from Home quick actions). */
export function useOpenFromQuery(): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    const yes = new URLSearchParams(window.location.search).get("new") === "1";
    if (yes) history.replaceState(history.state, "", window.location.pathname);
    return yes;
  });
  return [open, setOpen];
}

/** Number field with − and + buttons. */
export function QtyInput({
  value,
  onChange,
  min = 1,
  max = 99999,
  label = "Units",
}: {
  value: string;
  onChange: (v: string) => void;
  min?: number;
  max?: number;
  label?: string;
}) {
  const n = Number(value) || 0;
  const set = (v: number) => onChange(String(Math.min(max, Math.max(min, v))));
  return (
    <div className="flex gap-2" role="group" aria-label={label}>
      <Button variant="secondary" aria-label="One less" disabled={n <= min} className="h-12 w-12 px-0 text-lg" onClick={() => set(n - 1)}>
        <Minus className="size-4" aria-hidden />
      </Button>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
        onBlur={() => set(n)}
        inputMode="numeric"
        aria-label={label}
        className="text-center text-lg font-bold"
      />
      <Button variant="secondary" aria-label="One more" disabled={n >= max} className="h-12 w-12 px-0 text-lg" onClick={() => set(n + 1)}>
        <Plus className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

/** Yes / no confirmation for actions that change someone's access or stock. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = "primary",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  tone?: "primary" | "danger";
  /** May be async. Returning false (or resolving to false) keeps the dialog open, e.g. after an error. */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={tone === "danger" ? "dangerSolid" : "primary"}
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                if ((await onConfirm()) !== false) onClose();
              } finally {
                setBusy(false);
              }
            }}
            autoFocus
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-base text-ink">{children}</div>
    </Modal>
  );
}
