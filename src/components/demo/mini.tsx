/* eslint-disable @next/next/no-img-element -- tiny static tutorial images */
/**
 * Small copies of the real screens, used only inside walkthrough videos.
 * Same colours, shapes and labels as the live interface, at a fixed 600x380 size.
 */
import {
  Boxes,
  Check,
  CircleHelp,
  Clock,
  History,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  ListChecks,
  LogOut,
  Radio,
  ReceiptIndianRupee,
  Search,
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

/** Flat drawings (public/tutorial), so the videos never show real or sample product photos. */
export const IMG = {
  smart: "/tutorial/smart.svg",
  band: "/tutorial/band.svg",
  classic: "/tutorial/classic.svg",
  chrono: "/tutorial/chrono.svg",
  field: "/tutorial/field.svg",
};

type Role = "super" | "staff" | "accounts";
/** Same order as the real menu (src/components/admin/nav.ts, grouped Control, Sales & money, Products & stock). */
const NAV: { label: string; icon: LucideIcon; roles: Role[] }[] = [
  { label: "Home", icon: LayoutDashboard, roles: ["super", "staff", "accounts"] },
  { label: "Who's online", icon: Radio, roles: ["super"] },
  { label: "Access codes", icon: KeyRound, roles: ["super"] },
  { label: "Team logins", icon: Users, roles: ["super"] },
  { label: "Login history", icon: History, roles: ["super"] },
  { label: "Settings", icon: Settings, roles: ["super"] },
  { label: "Help", icon: LifeBuoy, roles: ["super", "staff", "accounts"] },
  { label: "Sales", icon: ReceiptIndianRupee, roles: ["super", "accounts"] },
  { label: "Customers", icon: UsersRound, roles: ["super", "accounts"] },
  { label: "Goods returns", icon: Undo2, roles: ["super", "accounts"] },
  { label: "Money Manager", icon: PiggyBank, roles: ["super", "accounts"] },
  { label: "Payment modes", icon: Wallet, roles: ["super", "accounts"] },
  { label: "Products", icon: Watch, roles: ["super", "staff"] },
  { label: "Stock", icon: Boxes, roles: ["super", "staff"] },
  { label: "Warehouses", icon: Warehouse, roles: ["super", "staff"] },
  { label: "Categories & brands", icon: Tags, roles: ["super", "staff"] },
];

export const NAME: Record<Role, string> = { super: "Jash", staff: "Ravi", accounts: "Priya" };
const ROLE_NAME: Record<Role, string> = { super: "Super Admin", staff: "Staff", accounts: "Accounts" };

export function MiniShell({
  role = "super",
  active,
  title,
  sub,
  action,
  children,
  overlay,
  toast,
  menu,
}: {
  role?: Role;
  active: string;
  title: string;
  sub?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  overlay?: React.ReactNode;
  toast?: string | null;
  /** Show the bottom of the menu (How to use, Change password, Log out). */
  menu?: boolean;
}) {
  return (
    <div className="relative flex bg-paper text-ink" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <aside className="flex w-[128px] shrink-0 flex-col bg-ink px-2 py-3 text-paper">
        <img src="/brand/wordmark-white.png" alt="" className="ml-1.5 w-[84px]" />
        <div className="mt-2.5 rounded-lg bg-ink-2 px-2 py-1.5">
          <p className="text-[8px] font-bold">{NAME[role]}</p>
          <p className="text-[6.5px] font-bold uppercase tracking-[0.1em] text-sky">{ROLE_NAME[role]}</p>
        </div>
        <ul className="mt-2 flex min-h-0 flex-1 flex-col gap-px overflow-hidden">
          {NAV.filter((n) => n.roles.includes(role)).map((n) => (
            <li
              key={n.label}
              data-demo={`nav-${n.label}`}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[8px] font-semibold ${
                active === n.label ? "bg-paper text-ink" : "text-paper"
              }`}
            >
              <n.icon className="size-2.5 shrink-0" />
              <span className="flex-1 truncate">{n.label}</span>
            </li>
          ))}
        </ul>
        {menu && (
          <ul className="mt-1 flex shrink-0 flex-col gap-px border-t border-line-dark pt-1">
            {([["How to use", CircleHelp], ["Change password", KeyRound], ["Log out", LogOut]] as const).map(([label, Icon]) => (
              <li key={label} data-demo={`menu-${label}`} className="flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[8px] font-semibold text-paper">
                <Icon className="size-2.5 shrink-0" />
                <span className="flex-1 truncate">{label}</span>
              </li>
            ))}
          </ul>
        )}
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

export function MField({
  label,
  value,
  id,
  placeholder,
  focus,
  hint,
}: {
  label: string;
  value?: string;
  id?: string;
  placeholder?: string;
  focus?: boolean;
  hint?: string;
}) {
  return (
    <div>
      {label && <p className="mb-1 text-[7.5px] font-bold">{label}</p>}
      <div
        data-demo={id}
        className={`flex h-[22px] items-center rounded-md border bg-white px-2 text-[8.5px] ${focus ? "border-ink" : "border-line"} ${value ? "text-ink" : "text-slate/70"}`}
      >
        {value || placeholder}
        {focus && <span className="ml-px inline-block h-2.5 w-px animate-pulse bg-ink" />}
      </div>
      {hint && <p className="mt-0.5 text-[6.5px] font-semibold text-slate">{hint}</p>}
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

export function MToggle({ on, id, label }: { on: boolean; id?: string; label?: string }) {
  const sw = (
    <span data-demo={label ? undefined : id} className={`relative inline-block h-3.5 w-6 shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-ink" : "bg-line"}`}>
      <span className={`absolute top-0.5 size-2.5 rounded-full bg-white shadow transition-transform duration-300 ${on ? "translate-x-3" : "translate-x-0.5"}`} />
    </span>
  );
  if (!label) return sw;
  return (
    <span data-demo={id} className="flex items-center justify-between gap-2 text-[8px] font-bold">
      {label}
      {sw}
    </span>
  );
}

/** Money Manager tab bar, same five tabs as the real page. */
export const MONEY_TABS = ["Records", "Stats", "Accounts", "Budget", "Repeat"] as const;
export function MMoneyTabs({ active }: { active: string }) {
  return (
    <span className="inline-flex gap-0.5 rounded-full border border-line bg-white p-0.5">
      {MONEY_TABS.map((t) => (
        <span key={t} data-demo={`tab-${t}`} className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${active === t ? "bg-ink text-paper" : ""}`}>
          {t}
        </span>
      ))}
    </span>
  );
}

/** Small income / expense / net boxes used across Money Manager. */
export function MStats({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {items.map(([k, v], i) => (
        <div key={k} className={`rounded-lg border p-1.5 ${i === items.length - 1 ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
          <p className="text-[6px] font-bold uppercase opacity-70">{k}</p>
          <p className="text-[11px] font-extrabold">{v}</p>
        </div>
      ))}
    </div>
  );
}

export function MProgress({ pct, tone = "ink" }: { pct: number; tone?: "ink" | "warn" | "bad" }) {
  const c = tone === "bad" ? "bg-[#c0554f]" : tone === "warn" ? "bg-[#d9a441]" : "bg-ink";
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-paper">
      <div className={`h-full rounded-full transition-[width] duration-500 ${c}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

/** SVG ring chart like the real Donut (solid colour slices). */
export function MDonut({ slices, label, value, size = 88 }: { slices: [string, number, string][]; label: string; value: string; size?: number }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((a, s) => a + (s[1] / 100) * C, 0));
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 140 140" className="size-full -rotate-90">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#eceef1" strokeWidth="18" />
        {slices.map(([k, pct, color], i) => (
          <circle key={k} cx="70" cy="70" r={R} fill="none" stroke={color} strokeWidth="18" strokeDasharray={`${Math.max(0, (pct / 100) * C - 1.5)} ${C}`} strokeDashoffset={-starts[i]} />
        ))}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[5.5px] font-bold uppercase tracking-[0.1em] text-slate">{label}</span>
        <span className="text-[9px] font-extrabold">{value}</span>
      </span>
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
  isNew?: boolean;
  cats: string[];
}

export const WATCHES: MiniWatch[] = [
  { id: "w1", brand: "MERIDIAN", name: "Pulse S", code: "VK-4001", price: "₹3,500", img: IMG.smart, isNew: true, cats: ["Unisex"] },
  { id: "w2", brand: "NORTHLINE", name: "Field 42", code: "VK-2210", price: "₹6,100", img: IMG.field, cats: ["Men"] },
  { id: "w3", brand: "VANTAGE", name: "Panda Chrono 40", code: "VK-5120", price: "₹8,600", img: IMG.chrono, cats: ["Men", "Premium Range"] },
  { id: "w4", brand: "AUREL", name: "Petite 32", code: "VK-1034", price: "₹4,600", img: IMG.classic, cats: ["Women"] },
  { id: "w5", brand: "MERIDIAN", name: "Band 3", code: "VK-4012", price: "₹2,999", img: IMG.band, soldOut: true, cats: ["Unisex"] },
];

export const BRAND_TILES: [string, string, string][] = [
  ["Meridian", "2 watches", IMG.smart],
  ["Northline", "1 watch", IMG.field],
  ["Vantage", "1 watch", IMG.chrono],
  ["Aurel", "1 watch", IMG.classic],
];

export const CUSTOMER_TABS: [string, number][] = [
  ["All", 5],
  ["Unisex", 2],
  ["Men", 2],
  ["Women", 1],
  ["Premium Range", 1],
];

export function MiniCatalogue({
  listCount,
  inList = [],
  timer = "2h 00m",
  brand = null,
  tab = "All",
  children,
  overlay,
  side,
  toast,
}: {
  listCount: number;
  inList?: string[];
  timer?: string;
  /** Selected brand tile (null = All brands). */
  brand?: string | null;
  /** Selected category tab. */
  tab?: string;
  children?: React.ReactNode;
  overlay?: React.ReactNode;
  side?: React.ReactNode;
  toast?: string | null;
}) {
  const shown = WATCHES.filter((w) => (!brand || w.brand === brand.toUpperCase()) && (tab === "All" || w.cats.includes(tab)));
  return (
    <div className="relative overflow-hidden bg-ink text-paper" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <div className="flex h-9 items-center justify-between border-b border-line-dark px-4">
        <img src="/brand/wordmark-white.png" alt="" className="w-[84px]" />
        <div className="flex items-center gap-1.5">
          <span data-demo="timer" className="inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-1 text-[7.5px] font-bold text-mist">
            <Clock className="size-2.5" /> {timer}
          </span>
          <span data-demo="help-btn" className="inline-flex items-center rounded-full px-1 py-1 text-mist">
            <CircleHelp className="size-3" />
          </span>
          <span data-demo="list-btn" className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-1 text-[7.5px] font-bold text-ink">
            <ListChecks className="size-2.5" /> My list
            <span className={`rounded-full px-1 text-[6.5px] font-extrabold ${listCount ? "bg-sky" : "bg-ink/10"}`}>{listCount}</span>
          </span>
          <span data-demo="logout-btn" className="inline-flex items-center gap-1 rounded-full border border-line-dark px-2 py-1 text-[7.5px] font-bold">
            <LogOut className="size-2.5" /> Log out
          </span>
        </div>
      </div>
      <div className="px-4 pt-2.5">
        {children ?? (
          <>
            <p className="text-[7px] font-semibold text-mist">Welcome, Rahul Sharma</p>
            <p className="font-display text-[14px] leading-tight">{brand ?? "The collection"}</p>
            <p className="mt-1.5 text-[5.5px] font-bold uppercase tracking-[0.16em] text-slate">Shop by brand</p>
            <div className="mt-1 flex gap-1.5">
              {[["All brands", "5 watches", ""] as [string, string, string], ...BRAND_TILES].map(([n, sub, img]) => {
                const on = (brand ?? "All brands") === n;
                return (
                  <span key={n} data-demo={`brand-${n}`} className={`flex flex-1 items-center gap-1.5 rounded-lg border p-1 ${on ? "border-sky bg-sky/10" : "border-line-dark bg-ink-2"}`}>
                    <span className="flex size-[22px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-ink-3">
                      {img ? <img src={img} alt="" className="size-full object-cover" /> : <LayoutGrid className="size-2.5 text-mist" />}
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[7px] font-extrabold ${on ? "text-sky" : ""}`}>{n}</span>
                      <span className="block truncate text-[5.5px] font-semibold text-mist">{sub}</span>
                    </span>
                  </span>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-1">
              {CUSTOMER_TABS.map(([c, n]) => (
                <span key={c} data-demo={`cat-${c}`} className={`rounded-full border px-2 py-[3px] text-[7px] font-bold ${tab === c ? "border-royal bg-royal text-white" : "border-line-dark bg-ink-2"}`}>
                  {c} <span className="text-[6px] text-slate">{n}</span>
                </span>
              ))}
            </div>
            <div data-demo="search" className="mt-1.5 flex h-[20px] items-center gap-1.5 rounded-full border border-line-dark bg-ink-2 px-2 text-[7px] text-slate">
              <Search className="size-2.5" /> Search name or code
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {shown.map((w) => (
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
      <div className="relative">
        <img src={w.img} alt="" className={`aspect-square w-full object-cover ${w.soldOut ? "opacity-50" : ""}`} />
        {w.soldOut ? (
          <span className="absolute left-1 top-1 rounded-full bg-ink px-1.5 py-px text-[5.5px] font-extrabold uppercase tracking-[0.1em]">Sold out</span>
        ) : w.isNew ? (
          <span className="absolute left-1 top-1 rounded-full bg-sky px-1.5 py-px text-[5.5px] font-extrabold uppercase tracking-[0.1em] text-ink">New</span>
        ) : null}
      </div>
      <div className="px-1.5 pb-1.5 pt-1">
        <p className="text-[5.5px] font-bold tracking-[0.12em] text-mist">{w.brand}</p>
        <p className="truncate text-[7.5px] font-bold">{w.name}</p>
        <p className="text-[6px] text-slate">{w.code}</p>
        <p className="mt-0.5 text-[8px] font-extrabold">{w.price}</p>
      </div>
      <span
        data-demo={`add-${w.id}`}
        className={`absolute bottom-1.5 right-1.5 flex size-[16px] items-center justify-center rounded-full text-[10px] font-extrabold ${inList ? "bg-sky text-ink" : "bg-paper text-ink"}`}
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
