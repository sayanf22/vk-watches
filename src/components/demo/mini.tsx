/* eslint-disable @next/next/no-img-element -- tiny static tutorial images */
/**
 * Small copies of the real screens, used only inside walkthrough videos.
 * Same colours, shapes and labels as the live interface, at a fixed 600x380 size.
 */
import {
  Boxes,
  Check,
  Clock,
  History,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Radio,
  ReceiptIndianRupee,
  Settings,
  Tags,
  Undo2,
  PiggyBank,
  Users,
  UsersRound,
  Wallet,
  Warehouse,
  Watch,
  type LucideIcon,
} from "lucide-react";
import { SCREEN_H, SCREEN_W } from "./DemoPlayer";

export const IMG = {
  smart: "/tutorial/smart.webp",
  band: "/tutorial/band.webp",
  classic: "/tutorial/classic.webp",
  chrono: "/tutorial/chrono.webp",
  field: "/tutorial/field.webp",
};

type Role = "super" | "staff" | "accounts";
const NAV: { label: string; icon: LucideIcon; roles: Role[] }[] = [
  { label: "Home", icon: LayoutDashboard, roles: ["super", "staff", "accounts"] },
  { label: "Who's online", icon: Radio, roles: ["super"] },
  { label: "Access codes", icon: KeyRound, roles: ["super"] },
  { label: "Team logins", icon: Users, roles: ["super"] },
  { label: "Login history", icon: History, roles: ["super"] },
  { label: "Settings", icon: Settings, roles: ["super"] },
  { label: "Products", icon: Watch, roles: ["super", "staff"] },
  { label: "Stock", icon: Boxes, roles: ["super", "staff"] },
  { label: "Warehouses", icon: Warehouse, roles: ["super", "staff"] },
  { label: "Categories & brands", icon: Tags, roles: ["super", "staff"] },
  { label: "Sales", icon: ReceiptIndianRupee, roles: ["super", "accounts"] },
  { label: "Customers", icon: UsersRound, roles: ["super", "accounts"] },
  { label: "Money Manager", icon: PiggyBank, roles: ["super", "accounts"] },
  { label: "Goods returns", icon: Undo2, roles: ["super", "accounts"] },
  { label: "Payment modes", icon: Wallet, roles: ["super", "accounts"] },
];

export function MiniShell({
  role = "super",
  active,
  badge,
  title,
  sub,
  action,
  children,
  overlay,
  toast,
}: {
  role?: Role;
  active: string;
  badge?: number;
  title: string;
  sub?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  overlay?: React.ReactNode;
  toast?: string | null;
}) {
  return (
    <div className="relative flex bg-paper text-ink" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <aside className="flex w-[128px] shrink-0 flex-col bg-ink px-2 py-3 text-paper">
        <img src="/brand/wordmark-white.png" alt="" className="ml-1.5 w-[84px]" />
        <div className="mt-2.5 rounded-lg bg-ink-2 px-2 py-1.5">
          <p className="text-[8px] font-bold">{role === "super" ? "Jash" : role === "staff" ? "Ravi" : "Priya"}</p>
          <p className="text-[6.5px] font-bold uppercase tracking-[0.1em] text-sky">
            {role === "super" ? "Super Admin" : role === "staff" ? "Staff" : "Accounts"}
          </p>
        </div>
        <ul className="mt-2 flex flex-col gap-px">
          {NAV.filter((n) => n.roles.includes(role)).map((n) => (
            <li
              key={n.label}
              data-demo={`nav-${n.label}`}
              className={`flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[8px] font-semibold ${
                active === n.label ? "bg-paper text-ink" : "text-paper"
              }`}
            >
              <n.icon className="size-2.5 shrink-0" />
              <span className="flex-1 truncate">{n.label}</span>
              {n.label === "Approvals" && badge ? (
                <span className="rounded-full bg-sky px-1 text-[6.5px] font-extrabold text-ink">{badge}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </aside>
      <main className="relative flex-1 overflow-hidden px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[15px] font-extrabold tracking-tight">{title}</p>
            {sub && <p className="mt-0.5 max-w-[300px] text-[8px] leading-snug text-slate">{sub}</p>}
          </div>
          {action}
        </div>
        <div className="mt-3">{children}</div>
        {overlay && <div className="demo-fade absolute inset-0 z-30 flex items-center justify-center bg-ink/45 p-6">{overlay}</div>}
        {toast && (
          <div className="demo-pop absolute bottom-3 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-[8.5px] font-bold text-paper">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}

export function MBtn({
  id,
  children,
  tone = "dark",
  className = "",
}: {
  id?: string;
  children: React.ReactNode;
  tone?: "dark" | "light" | "danger" | "dangerSolid" | "accent" | "ok";
  className?: string;
}) {
  const t = {
    dark: "bg-ink text-paper",
    light: "border border-line bg-white text-ink",
    danger: "border border-[#f3c9c4] bg-white text-[#b3261e]",
    dangerSolid: "bg-[#b3261e] text-white",
    accent: "bg-sky text-ink",
    ok: "bg-[#2f9d64] text-white",
  }[tone];
  return (
    <span data-demo={id} className={`inline-flex h-[22px] items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[8px] font-bold ${t} ${className}`}>
      {children}
    </span>
  );
}

export function MCard({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <div data-demo={id} className={`rounded-[12px] border border-line bg-white ${className}`}>
      {children}
    </div>
  );
}

export function MBadge({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "dark" | "accent" | "ok" | "warn" | "bad" }) {
  const t = {
    plain: "bg-paper text-ink border-line",
    dark: "bg-ink text-paper border-ink",
    accent: "bg-[#e3eeff] text-[#0f2a52] border-[#cfe0ff]",
    ok: "bg-[#e6f6ee] text-[#14532d] border-[#c9ecd9]",
    warn: "bg-[#fff4e0] text-[#7a4b00] border-[#ffe2ad]",
    bad: "bg-[#fdecea] text-[#8c1d18] border-[#f6cdc9]",
  }[tone];
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-1.5 py-px text-[6.5px] font-bold ${t}`}>{children}</span>;
}

export function MField({ label, value, id, placeholder, focus }: { label: string; value?: string; id?: string; placeholder?: string; focus?: boolean }) {
  return (
    <div>
      <p className="mb-1 text-[7.5px] font-bold">{label}</p>
      <div
        data-demo={id}
        className={`flex h-[22px] items-center rounded-md border bg-white px-2 text-[8.5px] ${focus ? "border-ink" : "border-line"} ${value ? "text-ink" : "text-slate/70"}`}
      >
        {value || placeholder}
        {focus && <span className="ml-px inline-block h-2.5 w-px animate-pulse bg-ink" />}
      </div>
    </div>
  );
}

export function MModal({ title, children, footer, wide }: { title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`demo-pop w-full overflow-hidden rounded-[14px] bg-white shadow-2xl ${wide ? "max-w-[400px]" : "max-w-[300px]"}`}>
      <div className="border-b border-line px-3.5 py-2.5 text-[10.5px] font-extrabold">{title}</div>
      <div className="px-3.5 py-3">{children}</div>
      {footer && <div className="flex justify-end gap-1.5 border-t border-line px-3.5 py-2.5">{footer}</div>}
    </div>
  );
}

export function MThumb({ src, size = 28 }: { src: string; size?: number }) {
  return <img src={src} alt="" className="shrink-0 rounded-md object-cover" style={{ width: size, height: size }} />;
}

export function MSeg({ items, active, idPrefix }: { items: string[]; active: string; idPrefix?: string }) {
  return (
    <span className="inline-flex gap-0.5 rounded-full border border-line bg-white p-0.5">
      {items.map((i) => (
        <span
          key={i}
          data-demo={idPrefix ? `${idPrefix}-${i}` : undefined}
          className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${active === i ? "bg-ink text-paper" : "text-ink"}`}
        >
          {i}
        </span>
      ))}
    </span>
  );
}

export function MToggle({ on, id }: { on: boolean; id?: string }) {
  return (
    <span data-demo={id} className={`relative inline-block h-3.5 w-6 shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-ink" : "bg-line"}`}>
      <span className={`absolute top-0.5 size-2.5 rounded-full bg-white shadow transition-transform duration-300 ${on ? "translate-x-3" : "translate-x-0.5"}`} />
    </span>
  );
}

/* ---------- customer side ---------- */

export interface MiniWatch {
  id: string;
  brand: string;
  name: string;
  code: string;
  price: string;
  img: string;
  soldOut?: boolean;
}

export const WATCHES: MiniWatch[] = [
  { id: "w1", brand: "MERIDIAN", name: "Pulse S", code: "VK-4001", price: "₹3,500", img: IMG.smart },
  { id: "w2", brand: "NORTHLINE", name: "Field 42", code: "VK-2210", price: "₹6,100", img: IMG.field },
  { id: "w3", brand: "VANTAGE", name: "Panda Chrono 40", code: "VK-5120", price: "₹8,600", img: IMG.chrono },
  { id: "w4", brand: "AUREL", name: "Petite 32", code: "VK-1034", price: "₹4,600", img: IMG.classic },
];

export function MiniCatalogue({
  listCount,
  inList = [],
  timer = "2h 00m",
  children,
  overlay,
  side,
  toast,
}: {
  listCount: number;
  inList?: string[];
  timer?: string;
  children?: React.ReactNode;
  overlay?: React.ReactNode;
  side?: React.ReactNode;
  toast?: string | null;
}) {
  return (
    <div className="relative overflow-hidden bg-ink text-paper" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <div className="flex h-9 items-center justify-between border-b border-line-dark px-4">
        <img src="/brand/wordmark-white.png" alt="" className="w-[84px]" />
        <div className="flex items-center gap-1.5">
          <span data-demo="timer" className="inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-1 text-[7.5px] font-bold text-mist">
            <Clock className="size-2.5" /> {timer}
          </span>
          <span data-demo="list-btn" className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-1 text-[7.5px] font-bold text-ink">
            <ListChecks className="size-2.5" /> My list
            <span className={`rounded-full px-1 text-[6.5px] font-extrabold ${listCount ? "bg-sky" : "bg-ink/10"}`}>{listCount}</span>
          </span>
          <span className="inline-flex items-center rounded-full border border-line-dark px-1.5 py-1 text-[7.5px]">
            <LogOut className="size-2.5" />
          </span>
        </div>
      </div>
      <div className="px-4 pt-3">
        {children ?? (
          <>
            <p className="font-display text-[15px]">The collection</p>
            <div className="mt-2 flex gap-1">
              {["All watches", "Men", "Women", "Smart"].map((c, i) => (
                <span key={c} className={`rounded-full border px-2.5 py-1 text-[7.5px] font-bold ${i === 0 ? "border-paper bg-paper text-ink" : "border-line-dark bg-ink-2"}`}>
                  {c}
                </span>
              ))}
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {WATCHES.map((w) => (
                <MiniCard key={w.id} w={w} inList={inList.includes(w.id)} />
              ))}
            </div>
          </>
        )}
      </div>
      {overlay && <div className="demo-fade absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-5">{overlay}</div>}
      {side && (
        <div className="demo-fade absolute inset-0 z-30 bg-black/55">
          <div className="demo-in absolute inset-y-0 right-0 w-[250px] border-l border-line-dark bg-ink-2 p-3">{side}</div>
        </div>
      )}
      {toast && (
        <div className="demo-pop absolute left-1/2 top-11 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-sky px-3 py-1 text-[8px] font-bold text-ink">
          {toast}
        </div>
      )}
    </div>
  );
}

export function MiniCard({ w, inList }: { w: MiniWatch; inList: boolean }) {
  return (
    <div data-demo={`card-${w.id}`} className={`relative overflow-hidden rounded-[10px] border bg-ink-2 ${inList ? "border-sky/70" : "border-line-dark"}`}>
      <img src={w.img} alt="" className="aspect-square w-full object-cover" />
      <div className="px-2 pb-2 pt-1.5">
        <p className="text-[6px] font-bold tracking-[0.12em] text-mist">{w.brand}</p>
        <p className="truncate text-[8.5px] font-bold">{w.name}</p>
        <p className="text-[6.5px] text-slate">{w.code}</p>
        <p className="mt-1 text-[9px] font-extrabold">{w.price}</p>
      </div>
      <span
        data-demo={`add-${w.id}`}
        className={`absolute bottom-2 right-2 flex size-[18px] items-center justify-center rounded-full text-[11px] font-extrabold ${inList ? "bg-sky text-ink" : "bg-paper text-ink"}`}
      >
        {inList ? <Check className="size-2.5" strokeWidth={3} /> : "+"}
      </span>
    </div>
  );
}

export function MQty({ value, idPrefix }: { value: number | null; idPrefix: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full border border-line-dark bg-ink p-0.5">
      <span data-demo={`${idPrefix}-minus`} className="flex size-4 items-center justify-center rounded-full text-[9px]">−</span>
      <span className="w-5 text-center text-[8.5px] font-bold">{value ?? <span className="text-slate">–</span>}</span>
      <span data-demo={`${idPrefix}-plus`} className="flex size-4 items-center justify-center rounded-full bg-ink-3 text-[9px]">+</span>
    </span>
  );
}
