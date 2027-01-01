/* eslint-disable @next/next/no-img-element -- tiny static tutorial images */
/**
 * Walkthrough scripts: one short "video" per admin page, per Money Manager tab,
 * for the Help page, for changing your password and Forgot password (account.tsx), plus the customer side.
 * Each runs on a small copy of the real screen (see mini.tsx).
 */
import { ArrowLeftRight, ArrowRight, Check, Copy, Eye, ImagePlus, Mail, MessageCircle, Pencil, Play, Plus, RefreshCw, Settings2, Star, Trash2 } from "lucide-react";
import type { Role } from "@/lib/admin/db";
import { forgotDemo } from "./account";
import { demo, type AnyDemo } from "./DemoPlayer";
import {
  IMG,
  MBadge,
  MBtn,
  MCard,
  MDonut,
  MField,
  MiniCatalogue,
  MiniShell,
  MModal,
  MMoneyTabs,
  MProgress,
  MQty,
  MSeg,
  MStats,
  MThumb,
  MToggle,
  NAME,
} from "./mini";

/* ---------------- Home ---------------- */

function Quick({ items }: { items: string[] }) {
  return (
    <div className={`grid gap-2 ${items.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {items.map((label, i) => (
        <div key={label} data-demo={`qa${i + 1}`} className={`flex items-center gap-2 rounded-[12px] border p-2.5 ${i === 0 ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
          <span className={`flex size-5 items-center justify-center rounded-lg ${i === 0 ? "bg-ink-3" : "bg-paper"}`}><Plus className="size-3" /></span>
          <span className="flex-1 text-[9px] font-extrabold">{label}</span>
          <ArrowRight className="size-2.5" />
        </div>
      ))}
    </div>
  );
}

function Stats4({ items, dark }: { items: [string, string, string?][]; dark: number }) {
  return (
    <div data-demo="stats" className="grid grid-cols-4 gap-2">
      {items.map(([k, v, h], i) => (
        <div key={k} className={`rounded-[12px] border p-2 ${i === dark ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
          <p className={`text-[6.5px] font-bold uppercase tracking-[0.1em] ${i === dark ? "text-mist" : "text-slate"}`}>{k}</p>
          <p className="mt-0.5 text-[13px] font-extrabold">{v}</p>
          {h && <p className={`text-[6.5px] font-semibold ${i === dark ? "text-mist" : "text-slate"}`}>{h}</p>}
        </div>
      ))}
    </div>
  );
}

function MoneyLink() {
  return (
    <div data-demo="money" className="mt-2 flex items-center gap-2 rounded-[12px] border border-line bg-white px-3 py-1.5">
      <span className="flex size-6 items-center justify-center rounded-lg bg-ink text-paper"><Check className="size-3" /></span>
      <span className="flex-1">
        <span className="block text-[6.5px] font-bold uppercase tracking-[0.1em] text-slate">Money in all accounts</span>
        <span className="block text-[12px] font-extrabold">₹1,48,200</span>
      </span>
      <span className="text-right text-[7px] font-semibold">
        <span className="block text-[#14532d]">+ ₹1,42,000 in</span>
        <span className="block text-[#8c1d18]">− ₹1,10,400 out</span>
      </span>
      <ArrowRight className="size-3" />
    </div>
  );
}

function ListCard({ id, title, rows }: { id: string; title: string; rows: [string, React.ReactNode][] }) {
  return (
    <MCard id={id} className="p-2.5">
      <p className="flex justify-between text-[9px] font-extrabold">{title} <span className="text-[7px] font-bold underline">See all</span></p>
      {rows.map(([n, b]) => (
        <p key={n} className="mt-1.5 flex items-center justify-between border-t border-line pt-1.5 text-[7.5px] font-semibold">
          {n} {b}
        </p>
      ))}
    </MCard>
  );
}

const homeSuper = demo({
  title: "Home",
  theme: "admin",
  initial: { tap: false },
  screen: (s) => (
    <MiniShell active={s.tap ? "Money Manager" : "Home"} title="Hello, Jash" sub="Everything at a glance.">
      <Quick items={["Record sale", "Record return", "Add expense"]} />
      <div className="mt-2">
        <Stats4 dark={0} items={[["Sales today", "₹13,200", "2 sales"], ["Not paid", "₹4,200", "1 sale"], ["Customers online", "3", "48 customers in all"], ["New customers", "2", "this month"]]} />
      </div>
      <MoneyLink />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <ListCard
          id="sales"
          title="Latest sales"
          rows={[
            ["Time Zone Resellers · ₹13,200", <MBadge key="a" tone="warn">Not paid</MBadge>],
            ["Sana Khan · ₹6,899", <MBadge key="b" tone="ok">Paid</MBadge>],
          ]}
        />
        <ListCard
          id="running"
          title="Running out"
          rows={[
            ["Band 3", <MBadge key="a" tone="dark">Sold out</MBadge>],
            ["Petite 32", <MBadge key="b" tone="warn">1 left</MBadge>],
          ]}
        />
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Home shows what needs you today. The menu on the left opens every part of the panel.", ms: 3000 },
    { say: "The big buttons start the jobs you do most: record a sale, record a return or add an expense.", at: "qa1" },
    { say: "The boxes: today's sales, what customers still owe, customers online and new customers this month.", at: "stats" },
    { say: "The numbers refresh by themselves every few seconds. You never need to reload the page.", at: "stats", ms: 2800 },
    { say: "Latest sales and watches that are running out are listed below. Tap See all for the full page.", at: "running" },
    { say: "Money in all accounts opens Money Manager. Tap it.", at: "money", tap: true, then: () => ({ tap: true }) },
  ],
});

const homeStaff = demo({
  title: "Home",
  theme: "admin",
  initial: {},
  screen: () => (
    <MiniShell role="staff" active="Home" title="Hello, Ravi" sub="Products, photos and stock for all warehouses.">
      <Quick items={["Add product", "Add stock"]} />
      <div className="mt-2">
        <Stats4 dark={3} items={[["Products", "16"], ["Units in stock", "104"], ["Low stock", "2", "2 or fewer left"], ["Sold out", "3"]]} />
      </div>
      <div className="mt-2">
        <ListCard
          id="running"
          title="Running out"
          rows={[
            ["Band 3 · VK-4012 · Meridian", <MBadge key="a" tone="dark">Sold out</MBadge>],
            ["Petite 32 · VK-1034 · Aurel", <MBadge key="b" tone="warn">1 left</MBadge>],
            ["Field 42 · VK-2210 · Northline", <MBadge key="c" tone="warn">2 left</MBadge>],
          ]}
        />
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Your Home page. The menu on the left only shows the pages you need.", ms: 2800 },
    { say: "The big buttons start your most common jobs: add a product or add stock.", at: "qa1" },
    { say: "These boxes count products, units, low stock and sold-out watches. They refresh by themselves every few seconds.", at: "stats" },
    { say: "Running out lists watches with 2 or fewer left, so you know what to restock.", at: "running" },
  ],
});

const homeAccounts = demo({
  title: "Home",
  theme: "admin",
  initial: {},
  screen: () => (
    <MiniShell role="accounts" active="Home" title="Hello, Priya" sub="Record sales and returns, and keep the books.">
      <Quick items={["Record sale", "Record return", "Add expense"]} />
      <div className="mt-2">
        <Stats4 dark={0} items={[["Sales today", "₹13,200", "2 sales"], ["Not paid", "₹4,200", "1 sale"], ["Income this month", "₹1,42,000"], ["Expense this month", "₹1,10,400"]]} />
      </div>
      <MoneyLink />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <ListCard
          id="sales"
          title="Latest sales"
          rows={[
            ["Time Zone Resellers · ₹13,200", <MBadge key="a" tone="warn">Not paid</MBadge>],
            ["Sana Khan · ₹6,899", <MBadge key="b" tone="ok">Paid</MBadge>],
          ]}
        />
        <ListCard id="unpaid" title="Not paid yet" rows={[["Time Zone Resellers · #1003", <span key="a" className="font-extrabold">₹4,200</span>]]} />
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Your Home page. The menu on the left only shows the pages you need.", ms: 2800 },
    { say: "The big buttons start your most common jobs: record a sale, a return or an expense.", at: "qa1" },
    { say: "These boxes show today's sales, what is not paid yet, and this month's income and expense. They refresh by themselves.", at: "stats" },
    { say: "Not paid yet lists the oldest unpaid sales first, so you know whom to follow up.", at: "unpaid" },
    { say: "Money in all accounts opens Money Manager.", at: "money" },
  ],
});

/* ---------------- Who's online ---------------- */

const online = demo({
  title: "Who's online",
  theme: "admin",
  initial: { ask: null as null | "extend" | "logout", ends: "6:40 pm", left: "1h 10m", neha: true, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      active="Who's online"
      title="Who's online"
      sub="Add time to a customer's session, or log anyone out."
      toast={s.toast}
      overlay={
        s.ask === "extend" ? (
          <MModal title="Give Rahul Sharma 1 hour more?" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="yes-extend">Yes, add 1 hour</MBtn></>}>
            <div className="grid grid-cols-2 gap-1.5 text-center">
              <div data-demo="old-end" className="rounded-lg bg-paper p-2">
                <p className="text-[6.5px] font-bold uppercase text-slate">Ends now at</p>
                <p className="text-[12px] font-extrabold text-slate line-through">6:40 pm</p>
              </div>
              <div className="rounded-lg bg-[#e6f6ee] p-2">
                <p className="text-[6.5px] font-bold uppercase text-[#14532d]">Will end at</p>
                <p className="text-[12px] font-extrabold text-[#14532d]">7:40 pm</p>
              </div>
            </div>
          </MModal>
        ) : s.ask === "logout" ? (
          <MModal title="Log out Neha Gupta?" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="yes-out" tone="dangerSolid">Yes, log out</MBtn></>}>
            <p className="text-[8px] text-slate">Their catalogue closes at once. To come back they enter the access code again.</p>
          </MModal>
        ) : null
      }
    >
      <MSeg items={[`Customers ${s.neha ? 2 : 1}`, "Team 2"]} active={`Customers ${s.neha ? 2 : 1}`} />
      <MCard className="mt-2">
        {[
          { id: "rahul", n: "Rahul Sharma", t: "Reseller", tone: "accent" as const, line: `${s.left} left · ends ${s.ends}` },
          ...(s.neha ? [{ id: "neha", n: "Neha Gupta", t: "Normal user", tone: "plain" as const, line: "1h 40m left · ends 7:10 pm" }] : []),
        ].map((r, i) => (
          <div key={r.id} data-demo={`row-${r.id}`} className={`flex items-center gap-2 px-3 py-2.5 ${i ? "border-t border-line" : ""}`}>
            <span className="size-1.5 rounded-full bg-[#2f9d64]" />
            <span className="flex-1">
              <span className="flex items-center gap-1 text-[9px] font-bold">{r.n} <MBadge tone={r.tone}>{r.t}</MBadge></span>
              <span className="block text-[7.5px] font-bold">{r.line}</span>
            </span>
            <MBtn tone="light">+30 min</MBtn>
            <MBtn id={`plus1-${r.id}`} tone="light">+1 h</MBtn>
            <MBtn tone="light">+2 h</MBtn>
            <MBtn id={`out-${r.id}`} tone="danger">Log out</MBtn>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Everyone inside right now, with how long they have left and the clock time their session ends.", at: "row-rahul", ms: 3000 },
    { say: "Rahul needs more time. Tap +1 h.", at: "plus1-rahul", tap: true, then: (s) => ({ ...s, ask: "extend" as const }) },
    { say: "A check appears with the old and new end time, so time is never added by mistake.", at: "old-end", ms: 3000 },
    { say: "Tap Yes. Rahul's timer updates straight away; he doesn't need to sign in again.", at: "yes-extend", tap: true, then: (s) => ({ ...s, ask: null, ends: "7:40 pm", left: "2h 10m", toast: "Rahul Sharma: 1 hour added" }) },
    { say: "To end a session, tap Log out.", at: "out-neha", tap: true, then: (s) => ({ ...s, toast: null, ask: "logout" as const }) },
    { say: "Confirm, and their catalogue closes at once.", at: "yes-out", tap: true, then: (s) => ({ ...s, ask: null, neha: false, toast: "Neha Gupta logged out" }) },
  ],
});

/* ---------------- Access codes ---------------- */

const codes = demo({
  title: "Access codes",
  theme: "admin",
  initial: { shown: false, modal: false, code: "VKRS-8D2P", toast: null as string | null },
  screen: (s) => (
    <MiniShell
      active="Access codes"
      title="Access codes"
      sub="Each customer type has its own code and sees only its own prices."
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal title="New code for Resellers" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-code">Save code</MBtn></>}>
            <MField label="New code" value="VKRS-7HQ2" hint="Type your own or use the one we made for you." />
            <p className="mt-2 rounded-md bg-paper px-2 py-1.5 text-[7.5px] font-semibold text-slate">The old code stops working straight away. People already inside stay until their 2 hours end.</p>
            <div className="mt-2"><MToggle on={false} label="Also log out resellers who are inside now" /></div>
          </MModal>
        ) : null
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {[["Wholesalers", "VKWS-4M7Q", "₹6,200", 0], ["Resellers", s.code, "₹7,400", 1], ["Normal users", "VKNU-6T3H", "₹8,999", 2]].map(([t, c, p, on]) => (
          <MCard key={t as string} className="p-2.5">
            <p className="flex items-center justify-between text-[10px] font-extrabold">{t} <MBadge tone={on ? "ok" : "plain"}>{on} online</MBadge></p>
            <div className="mt-2 flex items-center justify-between rounded-lg bg-paper px-2 py-2">
              <span className="font-display text-[8.5px] tracking-[0.12em]">{s.shown ? c : "••••-••••"}</span>
              <span className="flex gap-1.5">
                <span data-demo={t === "Resellers" ? "eye" : undefined}><Eye className="size-3" /></span>
                <span data-demo={t === "Resellers" ? "copy" : undefined}><Copy className="size-3" /></span>
              </span>
            </div>
            <p className="mt-1.5 text-[7px] font-semibold text-slate">Example: Pulse S shows {p}</p>
            <MBtn id={t === "Resellers" ? "change" : undefined} tone="light" className="mt-2 w-full"><RefreshCw className="size-2.5" /> Change code</MBtn>
          </MCard>
        ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Three codes: one each for wholesalers, resellers and normal users. Each shows only its own prices.", ms: 3000 },
    { say: "Tap the eye to see a code.", at: "eye", tap: true, then: (s) => ({ ...s, shown: true }) },
    { say: "Tap the copy button, then paste the code into WhatsApp for that customer.", at: "copy", tap: true, then: (s) => ({ ...s, toast: "Code copied" }) },
    { say: "Code shared with the wrong person? Tap Change code.", at: "change", tap: true, then: (s) => ({ ...s, toast: null, modal: true }) },
    { say: "We suggest a new code, or type your own. Save it and the old one stops working.", at: "save-code", tap: true, then: (s) => ({ ...s, modal: false, code: "VKRS-7HQ2", toast: "Code changed" }) },
  ],
});

/* ---------------- Team ---------------- */

const team = demo({
  title: "Team logins",
  theme: "admin",
  initial: { modal: false, typed: 0, invite: false, added: false, used: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      active="Team logins"
      title="Team logins"
      sub="Logins for staff and accounts. They stay signed in for up to 30 days."
      action={<MBtn id="add-login"><Plus className="size-2.5" /> Add login</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal title="Add login" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-login">Add login</MBtn></>}>
            <p className="mb-1 text-[7.5px] font-bold">What can they do?</p>
            <MSeg items={["Staff · products & stock", "Accounts · sales & returns"]} active="Staff · products & stock" />
            <div className="mt-2 flex flex-col gap-1.5">
              <MField id="f-name" label="Name" value={s.typed >= 1 ? "Sameer" : ""} placeholder="e.g. Ravi" focus={s.typed === 0} />
              <MField id="f-id" label="Email or login ID" value={s.typed >= 2 ? "sameer@gmail.com" : ""} placeholder="e.g. ravi@gmail.com" focus={s.typed === 1} />
              <div>
                <p className="mb-1 text-[7.5px] font-bold">First sign-in</p>
                <MSeg items={["Type a password", "Send an invite email"]} active={s.invite ? "Send an invite email" : "Type a password"} idPrefix="first" />
                {s.invite && <p className="demo-fade mt-1 text-[6.5px] font-semibold text-slate">We email sameer@gmail.com a link to choose their own password. It works once, for 3 days.</p>}
              </div>
              {!s.invite && <MField id="f-pw" label="Password" value="k7mp2wqa9xrt" hint="Share it with them in person or on WhatsApp." />}
            </div>
          </MModal>
        ) : null
      }
    >
      <MCard>
        {[
          { n: "Ravi", r: "Staff", id: "ravi@gmail.com", last: "last in 2 h ago", email: true, pending: false, used: false },
          { n: "Priya", r: "Accounts", id: "priya.vk", last: "last in 1 d ago", email: false, pending: false, used: false },
          ...(s.added ? [{ n: "Sameer", r: "Staff", id: "sameer@gmail.com", last: s.used ? "last in just now" : "invite sent just now", email: true, pending: !s.used, used: s.used }] : []),
        ].map((m, i) => (
          <div key={m.n} className={`flex items-center gap-2 px-3 py-2 ${i ? "border-t border-line" : ""} ${m.n === "Sameer" ? "demo-in" : ""}`}>
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-paper text-[8px] font-extrabold">{m.n[0]}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[9px] font-bold">
                {m.n} <MBadge tone={m.r === "Staff" ? "accent" : "warn"}>{m.r}</MBadge>
                {m.pending && <MBadge tone="warn">Invite not used yet</MBadge>}
                {m.used && <MBadge tone="ok">Invite used</MBadge>}
              </span>
              <span className="block truncate text-[7px] font-semibold text-slate">Login: {m.id} · {m.last}</span>
            </span>
            {m.email && (
              <MBtn id={m.n === "Sameer" ? "resend" : m.n === "Ravi" ? "reset-link" : undefined} tone="light">
                <Mail className="size-2.5" /> {m.pending ? "Resend invite" : "Send reset link"}
              </MBtn>
            )}
            <MBtn id={m.n === "Ravi" ? "new-pw" : undefined} tone="light">New password</MBtn>
            <MBtn id={m.n === "Ravi" ? "edit" : undefined} tone="light">Edit</MBtn>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Your team's logins. Staff manage products and stock; accounts record sales, returns and money.", ms: 2800 },
    { say: "Tap Add login.", at: "add-login", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Pick Staff or Accounts and type their name.", at: "f-name", then: (s) => ({ ...s, typed: 1 }) },
    { say: "Type their email address, or any short login ID. They type it to sign in.", at: "f-id", then: (s) => ({ ...s, typed: 2 }) },
    { say: "First sign-in, Type a password: we make one for you to share in person or on WhatsApp. A login ID without @ always uses this.", at: "f-pw", ms: 3200 },
    { say: "Or tap Send an invite email. We email them a link to choose their own password. It works once, for 3 days.", at: "first-Send an invite email", tap: true, then: (s) => ({ ...s, invite: true }), ms: 3200 },
    { say: "Tap Add login. The invite is on its way.", at: "save-login", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Invite sent to sameer@gmail.com" }) },
    { say: "Until Sameer sets a password, his row shows Invite not used yet. No email? Tap Resend invite, then tap again to confirm. The old link stops working.", at: "resend", tap: true, ms: 3400, then: (s) => ({ ...s, toast: "Invite sent to sameer@gmail.com" }) },
    { say: "Once he has chosen a password, the row shows Invite used, and he signs in like everyone else.", ms: 3000, then: (s) => ({ ...s, used: true, toast: null }) },
    { say: "Someone forgot their password? Send reset link emails them a link to choose a new one (it works for 3 days).", at: "reset-link", ms: 3000 },
    { say: "Or tap New password to type one and share it. Logins without an email only have New password.", at: "new-pw" },
    { say: "Edit renames a login, changes the role, or turns it off. A turned-off login's email links stop working.", at: "edit" },
  ],
});

/* ---------------- History ---------------- */

const history = demo({
  title: "Login history",
  theme: "admin",
  initial: { f: "All" },
  screen: (s) => {
    const rows = [
      ["Rahul Sharma", "Reseller", "6:10 pm", "-", "Online now", "ok"],
      ["Priya", "Accounts", "3:05 pm", "-", "Online now", "ok"],
      ["Neha Gupta", "Normal user", "2:20 pm", "4:20 pm", "Time ended", "plain"],
      ["Rohit S", "Reseller", "11:02 am", "11:40 am", "Logged out by admin", "bad"],
    ].filter((r) => s.f === "All" || r[1] !== "Accounts");
    return (
      <MiniShell active="Login history" title="Login history" sub="Every sign-in with its login and logout time.">
        <div className="flex gap-2">
          <MField label="" placeholder="Search name or mobile" />
          <MSeg items={["All", "Customers", "Team"]} active={s.f} idPrefix="f" />
        </div>
        <MCard className="mt-2">
          <div className="grid grid-cols-[1.3fr_1fr_0.8fr_0.8fr_1.2fr] gap-1 border-b border-line px-3 py-1.5 text-[6.5px] font-bold uppercase text-slate">
            <span>Name</span><span>Type</span><span>In</span><span>Out</span><span>How it ended</span>
          </div>
          {rows.map((r) => (
            <div key={r[0]} data-demo={r[0] === "Rohit S" ? "row-ended" : undefined} className="grid grid-cols-[1.3fr_1fr_0.8fr_0.8fr_1.2fr] items-center gap-1 border-t border-line px-3 py-1.5 text-[7.5px] font-semibold first:border-0">
              <span className="font-bold">{r[0]}</span><span>{r[1]}</span><span>{r[2]}</span><span>{r[3]}</span>
              <span><MBadge tone={r[5] as "ok" | "plain" | "bad"}>{r[4]}</MBadge></span>
            </div>
          ))}
        </MCard>
      </MiniShell>
    );
  },
  beats: [
    { say: "A record of every sign-in: who came in, when, and when they left.", ms: 2800 },
    { say: "Tap Customers to hide team sign-ins.", at: "f-Customers", tap: true, then: () => ({ f: "Customers" }) },
    { say: "How it ended tells you if they logged out, their time ended, or you logged them out.", at: "row-ended" },
  ],
});

/* ---------------- Settings ---------------- */

const settings = demo({
  title: "Settings",
  theme: "admin",
  initial: { phone: "8169506665", focus: false, pw: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell active="Settings" title="Settings" sub="Contact details on the website and your own login." toast={s.toast}>
      <div className="grid grid-cols-2 gap-2">
        <MCard className="p-3">
          <p className="mb-2 text-[9.5px] font-extrabold">Contact on the website</p>
          <div className="flex flex-col gap-1.5">
            <MField id="phone" label="Phone number" value={s.phone} focus={s.focus} hint={`Shown as ${s.phone.slice(0, 5)} ${s.phone.slice(5)} on the website footer.`} />
            <MField label="WhatsApp link" value="https://wa.me/qr/TPQF6CLLGKROD1" />
            <MField id="wa-num" label="WhatsApp number for product enquiries" value="8169506665" />
          </div>
          <div className="mt-2 flex justify-end"><MBtn id="save">Save contact details</MBtn></div>
        </MCard>
        <MCard id="login" className="p-3">
          <p className="mb-2 text-[9.5px] font-extrabold">Your login</p>
          <div className="flex flex-col gap-1.5">
            <MField label="Login email" value="vkwatches8@gmail.com" />
            <MField label="Current password" value={s.pw ? "••••••••" : ""} />
            <div className="grid grid-cols-2 gap-1.5">
              <MField label="New password" value={s.pw ? "••••••••••" : ""} />
              <MField label="New password again" value={s.pw ? "••••••••••" : ""} />
            </div>
            <MToggle on label="Log out my other devices" />
          </div>
          <div className="mt-2 flex justify-end"><MBtn id="change-pw">Change password</MBtn></div>
        </MCard>
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "The phone number is shown in the website footer. Tap it to change it.", at: "phone", then: (s) => ({ ...s, focus: true, phone: "9000012345" }) },
    { say: "Customers' WhatsApp enquiries for a watch or a whole list go to this number.", at: "wa-num" },
    { say: "Tap Save contact details. The website shows the new details within a minute.", at: "save", tap: true, then: (s) => ({ ...s, focus: false, toast: "Contact details saved. The website shows them within a minute." }) },
    { say: "Your login: type your current password, then the new one twice.", at: "login", then: (s) => ({ ...s, toast: null, pw: true }) },
    { say: "Tap Change password. Your other devices are logged out unless you switch that off.", at: "change-pw", tap: true, then: (s) => ({ ...s, pw: false, toast: "Password changed" }) },
  ],
});

/* ---------------- Products ---------------- */

const products = demo({
  title: "Products",
  theme: "admin",
  initial: { modal: false, photo: 0 as 0 | 1 | 2, typed: 0, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="staff"
      active="Products"
      title="Products"
      sub="Add watches with photos and the 3 prices."
      action={<MBtn id="add"><Plus className="size-2.5" /> Add product</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add product" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Add product</MBtn></>}>
            <p className="text-[8px] font-bold">Photos</p>
            <p className="text-[6.5px] font-semibold text-slate">Up to 8. The first one is the cover. Keep the watch in the middle of a square photo.</p>
            <div className="mt-1 flex gap-1.5">
              {s.photo === 2 && (
                <span className="demo-pop relative">
                  <MThumb src={IMG.band} size={42} />
                  <span className="absolute left-0.5 top-0.5 inline-flex items-center gap-0.5 rounded-full bg-ink px-1 text-[5px] font-bold text-paper"><Star className="size-1.5" /> Cover</span>
                </span>
              )}
              <span data-demo="photo" className="flex size-[42px] flex-col items-center justify-center rounded-md border border-dashed border-line text-[6.5px] font-bold text-slate">
                <ImagePlus className="size-3" /> {s.photo === 1 ? "Adding…" : "Add photos"}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              <MField id="name" label="Watch name" value={s.typed >= 1 ? "Band 3" : ""} placeholder="e.g. Heritage Diver 41" />
              <MField label="Product code" value="VK-1017" />
              <MField label="Brand" value={s.typed >= 1 ? "Meridian" : "Pick a brand"} />
            </div>
            <p className="mb-1 mt-1.5 text-[7.5px] font-bold">Categories</p>
            <div data-demo="cats" className="flex gap-1">
              {["Unisex", "Men", "Women", "Premium Range"].map((c) => (
                <span key={c} className={`rounded-full border px-2 py-[3px] text-[7px] font-bold ${s.typed >= 1 && c === "Unisex" ? "border-ink bg-ink text-paper" : "border-line"}`}>{c}</span>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <MField id="prices" label="Wholesale" value={s.typed >= 2 ? "2,100" : ""} placeholder="0" />
              <MField label="Reseller" value={s.typed >= 2 ? "2,500" : ""} placeholder="0" />
              <MField label="Normal" value={s.typed >= 2 ? "2,999" : ""} placeholder="0" />
            </div>
          </MModal>
        ) : null
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {[...(s.added ? [["Band 3", "MERIDIAN", IMG.band, "New"]] : []), ["Pulse S", "MERIDIAN", IMG.smart, "26 in stock"], ["Panda Chrono 40", "VANTAGE", IMG.chrono, "7 in stock"], ["Petite 32", "AUREL", IMG.classic, "6 in stock"]]
          .slice(0, 3)
          .map(([n, brand, img, b]) => (
            <MCard key={n} className={`flex gap-2 p-2 ${n === "Band 3" ? "demo-in" : ""}`}>
              <MThumb src={img} size={44} />
              <span className="min-w-0">
                <span className="block text-[6px] font-bold tracking-[0.12em] text-slate">{brand}</span>
                <span className="block text-[9px] font-extrabold">{n}</span>
                <MBadge tone={b === "New" ? "accent" : "ok"}>{b}</MBadge>
              </span>
            </MCard>
          ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Every watch in the catalogue. Tap Add product to add a new one.", at: "add", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Tap Add photos and pick photos from your phone or computer. Each one uploads straight away.", at: "photo", tap: true, then: (s) => ({ ...s, photo: 1 as const }) },
    { say: "The first photo is the cover. Square photos with the watch in the middle look best.", at: "photo", then: (s) => ({ ...s, photo: 2 as const }) },
    { say: "Type the name, pick the brand and every category that fits.", at: "cats", then: (s) => ({ ...s, typed: 1 }) },
    { say: "Enter all 3 prices. Each customer type only ever sees its own price.", at: "prices", then: (s) => ({ ...s, typed: 2 }) },
    { say: "Tap Add product. Customers see it within a minute, with a NEW badge for 7 days.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Product added. Customers can see it now." }) },
  ],
});

/* ---------------- Stock ---------------- */

const stock = demo({
  title: "Stock",
  theme: "admin",
  initial: { modal: null as null | "edit" | "review", reason: false, w1: 3, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="staff"
      active="Stock"
      title="Stock"
      sub="Add, remove, move or set the exact count."
      toast={s.toast}
      overlay={
        s.modal === "edit" ? (
          <MModal wide title="Field 42" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="review">Review →</MBtn></>}>
            <div className="grid grid-cols-4 gap-1">
              {[["Add", "New units"], ["Remove", "Damaged, lost"], ["Move", "Between"], ["Set count", "After counting"]].map(([a, h]) => (
                <span key={a} className={`rounded-lg border px-1.5 py-1 ${a === "Remove" ? "border-ink bg-ink text-paper" : "border-line"}`}>
                  <span className="block text-[8px] font-extrabold">{a}</span>
                  <span className="block text-[6px] opacity-70">{h}</span>
                </span>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <MField label="Warehouse" value="Warehouse 1 (3)" />
              <MField label="Units" value="1" />
            </div>
            <p className="mt-2 text-[7.5px] font-bold">Why are you removing it?</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {["Damaged", "Lost or missing", "Sent for repair", "Counting mistake"].map((r) => (
                <span key={r} data-demo={`r-${r}`} className={`rounded-full border px-2 py-0.5 text-[7px] font-bold ${s.reason && r === "Damaged" ? "border-ink bg-ink text-paper" : "border-line"}`}>{r}</span>
              ))}
            </div>
          </MModal>
        ) : s.modal === "review" ? (
          <MModal title="Field 42" footer={<><MBtn tone="light">Back</MBtn><MBtn id="yes" tone="dangerSolid">Yes, remove stock</MBtn></>}>
            <p className="text-[8.5px] font-semibold">Please check before saving:</p>
            <div data-demo="change" className="mt-1.5 flex items-center justify-between rounded-lg border border-line px-2.5 py-2">
              <span className="text-[8.5px] font-bold">Warehouse 1</span>
              <span className="text-[12px] font-extrabold"><span className="text-slate">3</span> → <span className="text-[#b3261e]">2</span></span>
            </div>
            <p className="mt-1.5 text-[7.5px] text-slate">Reason: Damaged</p>
          </MModal>
        ) : null
      }
    >
      <MCard>
        {[["Field 42", IMG.field, s.w1, 0, 3], ["Pulse S", IMG.smart, 12, 8, 6], ["Petite 32", IMG.classic, 0, 5, 1]].map(([n, img, a, b, c], i) => (
          <div key={n as string} className={`flex items-center gap-2 px-3 py-2 ${i ? "border-t border-line" : ""}`}>
            <MThumb src={img as string} size={24} />
            <span className="w-[62px] text-[8.5px] font-bold">{n}</span>
            {[a, b, c].map((v, k) => (
              <span key={k} data-demo={i === 0 && k === 0 ? "w1" : undefined} className="w-[44px] rounded-md bg-paper px-1.5 py-0.5">
                <span className="block text-[5.5px] font-bold uppercase text-slate">Wh {k + 1}</span>
                <span className="text-[10px] font-extrabold">{v as number}</span>
              </span>
            ))}
            <span className="flex flex-1 justify-end gap-1">
              <MBtn>+ Add</MBtn>
              <MBtn id={i === 0 ? "remove" : undefined} tone="light">− Remove</MBtn>
              <MBtn tone="light">Move</MBtn>
              <MBtn id={i === 0 ? "set" : undefined} tone="light">Set count</MBtn>
            </span>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Stock shows units in each of the 3 warehouses for every watch.", ms: 2800 },
    { say: "One Field 42 got damaged. Tap − Remove on its row.", at: "remove", tap: true, then: (s) => ({ ...s, modal: "edit" as const }) },
    { say: "Pick the warehouse and units, then the reason. Tap Damaged.", at: "r-Damaged", tap: true, then: (s) => ({ ...s, reason: true }) },
    { say: "Tap Review.", at: "review", tap: true, then: (s) => ({ ...s, modal: "review" as const }) },
    { say: "You see the change before it's saved: Warehouse 1 goes from 3 to 2.", at: "change", ms: 3000 },
    { say: "Tap Yes. Stock is updated and the change is recorded with your name.", at: "yes", tap: true, then: (s) => ({ ...s, modal: null, w1: 2, toast: "Field 42: stock saved (5 total)" }) },
    { say: "After a stock count, use Set count to type the exact number. Sales and returns change stock by themselves.", at: "set", then: (s) => ({ ...s, toast: null }) },
  ],
});

/* ---------------- Warehouses ---------------- */

const warehouses = demo({
  title: "Warehouses",
  theme: "admin",
  initial: { modal: false, typed: false, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="staff"
      active="Warehouses"
      title="Warehouses"
      sub="All staff and accounts work on every warehouse."
      action={<MBtn id="add">+ Add warehouse</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal title="Add warehouse" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save</MBtn></>}>
            <MField id="name" label="Name" value={s.typed ? "Warehouse 4" : ""} placeholder="e.g. Main godown" focus={!s.typed} />
            <div className="mt-1.5"><MField label="Address or note (optional)" value={s.typed ? "New market" : ""} /></div>
          </MModal>
        ) : null
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {[["Warehouse 1", "Main godown", 46], ["Warehouse 2", "City store", 30], ["Warehouse 3", "Back store", 28], ...(s.added ? [["Warehouse 4", "New market", 0]] : [])].map(([n, p, u]) => (
          <MCard key={n as string} className={`p-2.5 ${n === "Warehouse 4" ? "demo-in" : ""}`}>
            <p className="text-[10px] font-extrabold">{n}</p>
            <p className="text-[7px] text-slate">{p}</p>
            <div className="mt-1.5 rounded-md bg-paper px-2 py-1"><p className="text-[6.5px] text-slate">Units</p><p className="text-[12px] font-extrabold">{u}</p></div>
          </MCard>
        ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Each card shows a warehouse and how many units it holds.", ms: 2600 },
    { say: "Tap Add warehouse to add a new location.", at: "add", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Type a name and, if you like, an address.", at: "name", then: (s) => ({ ...s, typed: true }) },
    { say: "Save. It's ready for stock straight away. A warehouse can only be deleted when it's empty.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Warehouse saved" }) },
  ],
});

/* ---------------- Categories ---------------- */

const categories = demo({
  title: "Categories & brands",
  theme: "admin",
  initial: { typed: false, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell role="staff" active="Categories & brands" title="Categories & brands" sub="Customers filter the catalogue by these. Only ones with products show to customers." toast={s.toast}>
      <div className="grid grid-cols-2 gap-2">
        {([
          ["Categories", [["Unisex", 6], ["Men", 7], ["Women", 4], ["Premium Range", 3]]],
          ["Brands", [["Aurel", 3], ["Meridian", 5], ["Northline", 4], ["Vantage", 4]]],
        ] as [string, [string, number][]][]).map(([t, list]) => {
          const isBrands = t === "Brands";
          const rows = [...list, ...(isBrands && s.added ? [["Titan", 0] as [string, number]] : [])];
          return (
            <MCard key={t}>
              <p className="flex justify-between border-b border-line px-3 py-2 text-[9.5px] font-extrabold">{t} <MBadge>{rows.length}</MBadge></p>
              <div className="flex gap-1.5 border-b border-line p-2">
                <div className="flex-1">
                  <MField id={isBrands ? "new" : undefined} label="" value={isBrands && s.typed && !s.added ? "Titan" : ""} placeholder={isBrands ? "e.g. Titan" : "e.g. Couple watches"} focus={isBrands && !s.added} />
                </div>
                <MBtn id={isBrands ? "add" : undefined} className="self-end"><Plus className="size-2.5" /> Add</MBtn>
              </div>
              {rows.map(([n, c]) => (
                <p key={n} className={`flex items-center justify-between px-3 py-1 text-[8px] font-bold ${n === "Titan" ? "demo-in" : ""}`}>
                  {n}
                  <span className="flex items-center gap-1.5 text-[7px] font-semibold text-slate">
                    {c} products <Pencil className="size-2.5 text-ink" />
                  </span>
                </p>
              ))}
            </MCard>
          );
        })}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Brands become the brand tiles at the top of the catalogue. Categories become the tabs under them.", ms: 3000 },
    { say: "Type a new brand.", at: "new", then: (s) => ({ ...s, typed: true }) },
    { say: "Tap Add. It shows to customers once a visible watch uses it.", at: "add", tap: true, then: (s) => ({ ...s, added: true, toast: "Titan added" }) },
    { say: "Tap the pencil to rename one. A category or brand can be deleted only when no product uses it.", at: "new", then: (s) => ({ ...s, toast: null }) },
  ],
});

/* ---------------- Sales ---------------- */

const sales = demo({
  title: "Sales",
  theme: "admin",
  initial: { modal: false, cust: false, a: 0, b: 0, status: "paid" as "paid" | "unpaid", saved: false, toast: null as string | null },
  screen: (s) => {
    const total = s.a * 2900 + s.b * 5100;
    return (
      <MiniShell
        role="accounts"
        active="Sales"
        title="Sales"
        sub="Every sale, with the customer, the watches, and Paid or Not paid."
        action={<MBtn id="record">+ Record sale</MBtn>}
        toast={s.toast}
        overlay={
          s.modal ? (
            <MModal
              wide
              title="Record sale"
              footer={<><span className="mr-auto text-[10px] font-extrabold">Total ₹{total.toLocaleString("en-IN")}</span><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save sale</MBtn></>}
            >
              <div className="grid grid-cols-[1.15fr_1fr] gap-3">
                <div>
                  <MField label="Watches" placeholder="Search watch, code or brand" />
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {[["Pulse S", "₹2,900", IMG.smart, s.a], ["Field 42", "₹5,100", IMG.field, s.b]].map(([n, p, img, q], i) => (
                      <div key={n as string} data-demo={`tile-${i}`} className={`overflow-hidden rounded-lg border ${(q as number) > 0 ? "border-ink" : "border-line"}`}>
                        <img src={img as string} alt="" className="h-[52px] w-full object-cover" />
                        <p className="px-1.5 pt-1 text-[7.5px] font-bold">{n as string}</p>
                        <p className="px-1.5 pb-1 text-[7px] font-extrabold">{p as string}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  {!s.cust ? <MField id="cust" label="Customer" placeholder="Find by name or mobile" /> : (
                    <div className="demo-in rounded-lg bg-paper px-2 py-1.5">
                      <p className="text-[8px] font-extrabold">Mehta Watch House <MBadge tone="dark">Wholesaler</MBadge></p>
                      <p className="text-[7px] text-slate">+91 98123 45670</p>
                    </div>
                  )}
                  {s.a > 0 && <p className="demo-in rounded-lg border border-line px-2 py-1 text-[7.5px] font-bold">Pulse S × {s.a} · ₹{(s.a * 2900).toLocaleString("en-IN")}</p>}
                  {s.b > 0 && (
                    <p className="demo-in flex items-center justify-between rounded-lg border border-line px-2 py-1 text-[7.5px] font-bold">
                      Field 42 × {s.b} <span data-demo="qty-plus" className="rounded-full bg-ink px-1.5 text-paper">+</span>
                    </p>
                  )}
                  <p className="text-[7.5px] font-bold">Payment</p>
                  <span className="inline-flex gap-0.5 rounded-full border border-line p-0.5">
                    <span data-demo="st-paid" className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${s.status === "paid" ? "bg-ink text-paper" : ""}`}>Paid</span>
                    <span data-demo="st-unpaid" className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${s.status === "unpaid" ? "bg-ink text-paper" : ""}`}>Not paid</span>
                  </span>
                  <p className="text-[7px] font-semibold text-slate">{s.status === "paid" ? "UPI · goes into UPI wallet" : "Nothing is recorded in Money Manager yet"}</p>
                </div>
              </div>
            </MModal>
          ) : null
        }
      >
        <MCard>
          {[...(s.saved ? [["#1004", "Mehta Watch House", "Pulse S × 1, Field 42 × 2", "₹13,100", "Paid"]] : []), ["#1003", "Time Zone Resellers", "Chrono 43 × 1, Band 2 × 2", "₹13,200", "Not paid"], ["#1002", "Sana Khan", "Luna 34 × 1", "₹6,899", "Paid"]].map((r, i) => (
            <div key={r[0]} className={`grid grid-cols-[0.5fr_1.2fr_1.6fr_0.7fr_0.7fr] items-center gap-1 px-3 py-2 text-[7.5px] font-semibold ${i ? "border-t border-line" : ""} ${r[0] === "#1004" ? "demo-in" : ""}`}>
              <span className="font-bold">{r[0]}</span><span className="font-bold">{r[1]}</span><span>{r[2]}</span>
              <span><MBadge tone={r[4] === "Paid" ? "ok" : "warn"}>{r[4]}</MBadge></span><span className="text-right font-extrabold">{r[3]}</span>
            </div>
          ))}
        </MCard>
      </MiniShell>
    );
  },
  beats: [
    { say: "Every sale shows who bought, what, the amount and whether it is Paid or Not paid. Tap Record sale.", at: "record", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Step 1: pick the customer. Search by name or mobile, or add a new one on the spot. A mobile that already exists reuses that customer.", at: "cust", tap: true, then: (s) => ({ ...s, cust: true }) },
    { say: "Step 2: tap a watch to add it. Every watch shows its photo, brand, price and stock, so there is no typing.", at: "tile-0", tap: true, then: (s) => ({ ...s, a: 1 }) },
    { say: "Add more watches the same way. Use + to change the quantity.", at: "tile-1", tap: true, then: (s) => ({ ...s, b: 1 }) },
    { say: "Quantity up by one.", at: "qty-plus", tap: true, then: (s) => ({ ...s, b: 2 }) },
    { say: "Step 3: Not paid keeps the sale open. Nothing goes into Money Manager until it is marked paid.", at: "st-unpaid", tap: true, then: (s) => ({ ...s, status: "unpaid" as const }) },
    { say: "Choose Paid and how it was paid, and the money goes straight into that account.", at: "st-paid", tap: true, then: (s) => ({ ...s, status: "paid" as const }) },
    { say: "Tap Save sale. Stock goes down and the sale joins the customer's purchase history.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, saved: true, toast: "Sale #1004 saved" }) },
  ],
});

/* ---------------- Customers ---------------- */

const customers = demo({
  title: "Customers",
  theme: "admin",
  initial: { detail: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Customers"
      title="Customers"
      sub="Everyone who entered a code or was added by you."
      action={<MBtn>+ Add customer</MBtn>}
      toast={s.toast}
      overlay={
        s.detail ? (
          <MModal wide title="Mehta Watch House" footer={<><MBtn tone="light">Close</MBtn><MBtn id="repeat" tone="light">Repeat order</MBtn><MBtn>New sale</MBtn></>}>
            <div data-demo="stats" className="grid grid-cols-4 gap-1.5">
              {[["Total spent", "₹1,86,400"], ["Orders", "5"], ["Not paid", "₹0"], ["Between orders", "32 days"]].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-line p-1.5">
                  <p className="text-[6px] font-bold uppercase text-slate">{k}</p>
                  <p className="text-[10px] font-extrabold">{v}</p>
                </div>
              ))}
            </div>
            <div data-demo="chart" className="mt-2 flex h-[54px] items-end gap-[3px] border-b border-line">
              {[0, 0, 0, 0, 0, 0, 55, 0, 80, 0, 100, 40].map((h, i) => (
                <span key={i} className="flex-1 rounded-t bg-ink" style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="mt-1.5 text-[7.5px] font-semibold text-slate">Pulse S: bought in 4 orders · Repeat</p>
          </MModal>
        ) : null
      }
    >
      <MCard>
        {[["Mehta Watch House", "Wholesaler", "₹1,86,400", "dark"], ["Time Zone Resellers", "Reseller", "₹1,02,300", "accent"], ["Anil Traders", "Wholesaler", "₹68,000", "dark"], ["Sana Khan", "Normal user", "₹12,398", "plain"]].map(([n, t, v, tone], i) => (
          <div key={n} data-demo={`row-${i}`} className={`flex items-center gap-2 px-3 py-2 ${i ? "border-t border-line" : ""}`}>
            <span className="flex size-5 items-center justify-center rounded-full bg-paper text-[8px] font-extrabold">{n[0]}</span>
            <span className="flex-1 text-[8.5px] font-bold">{n} <MBadge tone={tone as "dark" | "accent" | "plain"}>{t}</MBadge></span>
            <span className="text-[8.5px] font-extrabold">{v}</span>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Customers join here the moment they enter a code. There is nothing to approve. You can also add customers, including business (B2B) ones.", ms: 3400 },
    { say: "Tap a customer to see their full purchase history.", at: "row-0", tap: true, then: (s) => ({ ...s, detail: true }) },
    { say: "Total spent after returns, number of orders, what is still not paid, and how many days they usually wait between orders.", at: "stats" },
    { say: "The chart shows each of the last 12 months, so you see the buying pattern at a glance.", at: "chart" },
    { say: "Repeat order opens a new sale with the same watches already added.", at: "repeat", tap: true, then: (s) => ({ ...s, toast: "Same watches added to a new sale" }) },
  ],
});

/* ---------------- Money Manager (overview) ---------------- */

const MONEY_SUB = "Money in, money out, and what is in each account.";

function EntryForm({ kind = "Expense", amount, cat, repeat, catId }: { kind?: string; amount: string; cat: string | null; repeat?: boolean | null; catId?: string }) {
  return (
    <>
      <MSeg items={["Expense", "Income", "Transfer"]} active={kind} />
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <MField label="Amount (₹)" value={amount} placeholder="0" />
        <MField label="Date" value="14 Dec 2026" />
        <MField label="Paid from account" value="Cash in hand" />
      </div>
      <p className="mt-2 text-[7.5px] font-bold">Category</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {["Rent", "Salary", "Electricity & water", "Transport", "Packaging"].map((c) => (
          <span key={c} data-demo={c === (catId ?? "Transport") ? "cat" : undefined} className={`rounded-full border px-2 py-[3px] text-[7.5px] font-bold ${cat === c ? "border-ink bg-ink text-paper" : "border-line"}`}>{c}</span>
        ))}
      </div>
      {repeat !== undefined && (
        <div className="mt-2 rounded-lg border border-line p-2">
          <MToggle id="repeat" on={!!repeat} label="Repeat this entry" />
          {repeat && (
            <div className="demo-in mt-1.5">
              <MSeg items={["Every week", "Every month", "Every year"]} active="Every month" />
              <p className="mt-1 text-[6.5px] font-semibold text-slate">The first one is dated 14 Dec 2026, then it repeats by itself.</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

const money = demo({
  title: "Money Manager",
  theme: "admin",
  initial: { tab: "Records", modal: false, cat: false, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Money Manager"
      title="Money Manager"
      sub={MONEY_SUB}
      action={<MBtn id="add"><Plus className="size-2.5" /> Add entry</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add entry" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save</MBtn></>}>
            <EntryForm amount="2,400" cat={s.cat ? "Transport" : null} />
          </MModal>
        ) : null
      }
    >
      <MMoneyTabs active={s.tab} />
      <div className="mt-2">
        {s.tab === "Records" && (
          <div className="demo-fade">
            <MStats items={[["Income", "₹1.4L"], ["Expense", s.added ? "₹1.1L" : "₹1.1L"], ["Net", "₹32K"]]} />
            <MCard className="mt-1.5">
              {[...(s.added ? [["Transport", "Courier", "−₹2,400", "bad"]] : []), ["Sales", "Sale #1002 · Sana Khan", "+₹6,899", "ok"], ["Rent", "Shop rent", "−₹25,000", "bad"]].map((r, i) => (
                <div key={r[1]} className={`flex items-center justify-between px-3 py-1.5 text-[8px] font-bold ${i ? "border-t border-line" : ""} ${r[0] === "Transport" ? "demo-in" : ""}`}>
                  <span>{r[0]} <span className="font-semibold text-slate">· {r[1]}</span></span>
                  <span className={r[3] === "ok" ? "text-[#14532d]" : "text-[#8c1d18]"}>{r[2]}</span>
                </div>
              ))}
            </MCard>
          </div>
        )}
        {s.tab === "Stats" && (
          <div className="demo-fade flex items-center gap-4 rounded-[12px] border border-line bg-white p-3">
            <MDonut label="Spent" value="₹1.1L" slices={[["Salary", 45, "#161616"], ["Rent", 27, "#6FA8FF"], ["Stock purchase", 18, "#64748B"], ["Other", 10, "#2f9d64"]]} />
            <ul className="flex-1 space-y-1 text-[8px] font-bold">
              {[["Salary", "45%"], ["Rent", "27%"], ["Stock purchase", "18%"], ["Other", "10%"]].map(([k, v]) => (
                <li key={k} className="flex justify-between"><span>{k}</span><span>{v}</span></li>
              ))}
            </ul>
          </div>
        )}
        {s.tab === "Accounts" && (
          <MCard className="demo-fade">
            {[["Cash in hand", "₹27,600"], ["Bank account", "₹1,12,400"], ["UPI wallet", "₹14,300"]].map(([n, v], i) => (
              <div key={n} className={`flex items-center justify-between px-3 py-2 text-[9px] font-bold ${i ? "border-t border-line" : ""}`}>
                {n}<span className="font-extrabold">{v}</span>
              </div>
            ))}
          </MCard>
        )}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Records shows this month's income, expense and net, with every entry below. Paid sales appear here by themselves.", ms: 3400 },
    { say: "Tap Add entry to record an expense, income or a transfer between accounts.", at: "add", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Type the amount, pick the account it came from and a category.", at: "cat", tap: true, then: (s) => ({ ...s, cat: true }) },
    { say: "Save. The account balance and the totals update at once.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Entry saved" }) },
    { say: "Stats shows where the money went, by week, month or year.", at: "tab-Stats", tap: true, then: (s) => ({ ...s, tab: "Stats", toast: null }) },
    { say: "Accounts shows what is in each account. Balances are worked out from every entry, so they can't drift.", at: "tab-Accounts", tap: true, then: (s) => ({ ...s, tab: "Accounts" }) },
    { say: "Budget sets a monthly limit per category, and Repeat posts rent and salary by themselves.", at: "tab-Budget" },
  ],
});

/* ---------------- Money Manager: Records tab ---------------- */

const DAYS_IN = [3, 7, 10, 12, 14];

const moneyRecords = demo({
  title: "Money Manager: Records",
  theme: "admin",
  initial: { view: "list" as "list" | "calendar", modal: false, cat: false, added: false, day: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Money Manager"
      title="Money Manager"
      sub={MONEY_SUB}
      action={<MBtn id="add"><Plus className="size-2.5" /> Add entry</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add entry" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save</MBtn></>}>
            <EntryForm amount="2,400" cat={s.cat ? "Transport" : null} />
          </MModal>
        ) : null
      }
    >
      <MMoneyTabs active="Records" />
      <div className="mt-2">
        <MStats items={[["Income", "₹1.4L"], ["Expense", s.added ? "₹1.1L" : "₹1.1L"], ["Net", "₹32K"]]} />
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="rounded-full border border-line bg-white px-2.5 py-[3px] text-[7.5px] font-extrabold">‹ December 2026 ›</span>
          <MSeg items={["All", "Income", "Expense", "Transfer"]} active="All" />
          <span className="ml-auto inline-flex gap-0.5 rounded-full border border-line bg-white p-0.5">
            <span data-demo="v-list" className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${s.view === "list" ? "bg-ink text-paper" : ""}`}>List</span>
            <span data-demo="v-cal" className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${s.view === "calendar" ? "bg-ink text-paper" : ""}`}>Calendar</span>
          </span>
        </div>
        {s.view === "list" ? (
          <MCard className="demo-fade mt-1.5 overflow-hidden">
            <p className="flex justify-between bg-paper px-3 py-1 text-[7px] font-bold text-slate">Mon, 14 Dec <span><span className="text-[#14532d]">+₹6,899</span> <span className="text-[#8c1d18]">−₹{s.added ? "27,400" : "25,000"}</span></span></p>
            {[...(s.added ? [["Transport", "Courier for the Delhi order · Cash in hand", "−₹2,400", "bad", ""]] : []), ["Sales", "Sale #1002 · Sana Khan · UPI wallet", "+₹6,899", "ok", "Sale"], ["Rent", "Shop rent · Bank account", "−₹25,000", "bad", "Repeat"]].map((r) => (
              <div key={r[0]} data-demo={r[4] === "Sale" ? "row-sale" : undefined} className={`flex items-center justify-between border-t border-line px-3 py-1.5 text-[8px] font-bold ${r[0] === "Transport" ? "demo-in" : ""}`}>
                <span>
                  <span className="flex items-center gap-1">{r[0]} {r[4] && <MBadge tone={r[4] === "Sale" ? "accent" : "plain"}>{r[4]}</MBadge>}</span>
                  <span className="block text-[6.5px] font-semibold text-slate">{r[1]}</span>
                </span>
                <span className={r[3] === "ok" ? "text-[#14532d]" : "text-[#8c1d18]"}>{r[2]}</span>
              </div>
            ))}
          </MCard>
        ) : (
          <MCard className="demo-fade mt-1.5 p-1.5">
            <div className="grid grid-cols-7 gap-0.5 text-center text-[5.5px] font-bold uppercase text-slate">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              <span />
              {Array.from({ length: 20 }).map((_, i) => {
                const d = i + 1;
                const has = DAYS_IN.includes(d);
                const sel = s.day && d === 14;
                return (
                  <span key={d} data-demo={d === 14 ? "day-14" : undefined} className={`flex h-[24px] flex-col items-center rounded border text-[6.5px] font-extrabold ${sel ? "border-ink bg-ink text-paper" : d === 14 ? "border-sky bg-[#eef4ff]" : "border-transparent"}`}>
                    {d}
                    {has && <span className={`text-[5px] font-bold ${sel ? "text-[#7fd4a8]" : "text-[#14532d]"}`}>₹{d}K</span>}
                    {d === 14 && <span className={`text-[5px] font-bold ${sel ? "text-[#ff8a80]" : "text-[#8c1d18]"}`}>₹27K</span>}
                  </span>
                );
              })}
            </div>
          </MCard>
        )}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Records shows this month's income, expense and net, then every entry, day by day. Use the arrows to change the month.", ms: 3200 },
    { say: "Paid sales and refunds come in by themselves, marked Sale or Refund. They are locked: change them from Sales or Returns.", at: "row-sale", ms: 3200 },
    { say: "Tap Add entry to record an expense, income or a transfer.", at: "add", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Type the amount and date, pick the account and a category.", at: "cat", tap: true, then: (s) => ({ ...s, cat: true }) },
    { say: "Tap Save. The totals and the account balance update at once. Tap an entry later to change or delete it.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Entry saved" }) },
    { say: "Tap Calendar to see each day's income in green and expense in red.", at: "v-cal", tap: true, then: (s) => ({ ...s, toast: null, view: "calendar" as const }) },
    { say: "Tap a day to see its entries, or to add one on that date.", at: "day-14", tap: true, then: (s) => ({ ...s, day: true }) },
  ],
});

/* ---------------- Money Manager: Stats tab ---------------- */

const BARS_MONTH = [3, 0, 6, 2, 0, 8, 4, 0, 5, 7, 1, 0, 9, 6];
const BARS_YEAR = [40, 55, 38, 62, 70, 52, 66, 58, 74, 80, 68, 90];

const moneyStats = demo({
  title: "Money Manager: Stats",
  theme: "admin",
  initial: { period: "Monthly", what: "Expense" },
  screen: (s) => {
    const year = s.period === "Yearly";
    const bars = year ? BARS_YEAR : BARS_MONTH;
    const max = Math.max(...bars);
    const slices: [string, number, string][] =
      s.what === "Expense"
        ? [["Salary", 45, "#161616"], ["Rent", 27, "#6FA8FF"], ["Stock purchase", 18, "#64748B"], ["Transport", 10, "#2f9d64"]]
        : [["Sales", 92, "#161616"], ["Other income", 8, "#6FA8FF"]];
    return (
      <MiniShell role="accounts" active="Money Manager" title="Money Manager" sub={MONEY_SUB} action={<MBtn><Plus className="size-2.5" /> Add entry</MBtn>}>
        <MMoneyTabs active="Stats" />
        <div className="mt-2 flex items-center gap-1.5">
          <MSeg items={["Weekly", "Monthly", "Yearly"]} active={s.period} idPrefix="p" />
          <span className="rounded-full border border-line bg-white px-2.5 py-[3px] text-[7.5px] font-extrabold">‹ {year ? "2026" : "December 2026"} ›</span>
        </div>
        <div className="mt-1.5"><MStats items={year ? [["Income", "₹16.2L"], ["Expense", "₹12.9L"], ["Net", "₹3.3L"]] : [["Income", "₹1.4L"], ["Expense", "₹1.1L"], ["Net", "₹32K"]]} /></div>
        <div className="mt-1.5 grid grid-cols-[1.2fr_1fr] gap-1.5">
          <MCard id="bars" className="p-2">
            <p className="text-[8px] font-extrabold">{year ? "Each month" : "Each day of the month"}</p>
            <p className="mt-0.5 flex gap-2 text-[6px] font-bold text-slate">
              <span className="flex items-center gap-0.5"><span className="size-1.5 rounded-sm bg-[#2f9d64]" /> Income</span>
              <span className="flex items-center gap-0.5"><span className="size-1.5 rounded-sm bg-[#c0554f]" /> Expense</span>
            </p>
            <div className="mt-1 flex h-[70px] items-end gap-[2px] border-b border-line">
              {bars.map((v, i) => (
                <span key={`${s.period}-${i}`} className="flex h-full flex-1 items-end gap-px">
                  <span className="w-full rounded-t-[2px] bg-[#2f9d64] transition-[height] duration-500" style={{ height: `${(v / max) * 100}%` }} />
                  <span className="w-full rounded-t-[2px] bg-[#c0554f] transition-[height] duration-500" style={{ height: `${((v * 0.7 + (i % 3)) / max) * 100}%` }} />
                </span>
              ))}
            </div>
          </MCard>
          <MCard id="cats" className="p-2">
            <p className="flex items-center justify-between text-[8px] font-extrabold">By category <MSeg items={["Expense", "Income"]} active={s.what} idPrefix="w" /></p>
            <div className="mt-1.5 flex items-center gap-2">
              <MDonut size={62} label={s.what === "Expense" ? "Spent" : "Earned"} value={s.what === "Expense" ? "₹1.1L" : "₹1.4L"} slices={slices} />
              <ul className="flex-1 space-y-0.5 text-[6.5px] font-bold">
                {slices.map(([k, v, c]) => (
                  <li key={k} className="flex items-center gap-1"><span className="size-1.5 rounded-sm" style={{ background: c }} /><span className="flex-1 truncate">{k}</span>{v}%</li>
                ))}
              </ul>
            </div>
          </MCard>
        </div>
      </MiniShell>
    );
  },
  beats: [
    { say: "Stats compares money in and out for a week, a month or a year. The arrows move to the previous or next one.", ms: 3200 },
    { say: "Green bars are income and red bars are expense, for each day of the month.", at: "bars" },
    { say: "Tap Yearly to see each month of the year.", at: "p-Yearly", tap: true, then: (s) => ({ ...s, period: "Yearly" }) },
    { say: "By category shows where the money went, biggest first.", at: "cats" },
    { say: "Tap Income to see where the money came from.", at: "w-Income", tap: true, then: (s) => ({ ...s, what: "Income" }) },
  ],
});

/* ---------------- Money Manager: Accounts tab ---------------- */

const moneyAccounts = demo({
  title: "Money Manager: Accounts",
  theme: "admin",
  initial: { modal: null as null | "transfer" | "account", moved: false, toast: null as string | null },
  screen: (s) => {
    const rows: [string, string, [string, string, string][]][] = [
      ["Cash", "cash", [["Cash in hand", s.moved ? "₹17,600" : "₹27,600", s.moved ? "−₹10,000" : "−₹0"]]],
      ["Bank", "bank", [["Bank account", s.moved ? "₹1,22,400" : "₹1,12,400", s.moved ? "+₹10,000" : "+₹0"]]],
      ["Wallet / UPI", "upi", [["UPI wallet", "₹14,300", "+₹0"]]],
    ];
    return (
      <MiniShell
        role="accounts"
        active="Money Manager"
        title="Money Manager"
        sub={MONEY_SUB}
        action={<MBtn><Plus className="size-2.5" /> Add entry</MBtn>}
        toast={s.toast}
        overlay={
          s.modal === "transfer" ? (
            <MModal wide title="Add entry" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-t">Save</MBtn></>}>
              <MSeg items={["Expense", "Income", "Transfer"]} active="Transfer" />
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <MField label="Amount (₹)" value="10,000" />
                <MField label="Date" value="14 Dec 2026" />
              </div>
              <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
                <MField label="From account" value="Cash in hand" />
                <ArrowRight className="mb-1.5 size-3 text-slate" />
                <MField label="To account" value="Bank account" />
              </div>
              <div className="mt-1.5"><MField label="Note (optional)" value="Cash for the bank" /></div>
            </MModal>
          ) : s.modal === "account" ? (
            <MModal title="Add account" footer={<><MBtn tone="light">Cancel</MBtn><MBtn>Save</MBtn></>}>
              <MField label="Name" placeholder="e.g. HDFC current account" focus />
              <p className="mb-1 mt-1.5 text-[7.5px] font-bold">Type</p>
              <MSeg items={["Cash", "Bank", "Wallet / UPI", "Card"]} active="Bank" />
              <div className="mt-1.5"><MField label="Opening balance (₹)" value="0" hint="What was in the account when you started." /></div>
            </MModal>
          ) : null
        }
      >
        <MMoneyTabs active="Accounts" />
        <div data-demo="total" className="mt-2 flex items-center gap-2 rounded-[12px] bg-ink p-2.5 text-paper">
          <span className="flex-1">
            <span className="block text-[6.5px] font-bold uppercase tracking-[0.1em] text-mist">Total in all accounts</span>
            <span className="block text-[14px] font-extrabold">₹1,54,300</span>
          </span>
          <MBtn id="transfer" tone="accent"><ArrowLeftRight className="size-2.5" /> Transfer</MBtn>
          <MBtn id="add-acc" tone="light"><Plus className="size-2.5" /> Account</MBtn>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {rows.map(([g, id, list]) => (
            <MCard key={g} id={`g-${id}`}>
              <p className="border-b border-line px-2.5 py-1.5 text-[8px] font-extrabold">{g}</p>
              {list.map(([n, bal, m]) => (
                <div key={n} className="px-2.5 py-1.5">
                  <p className="flex items-center justify-between text-[8px] font-extrabold">{n} <Pencil className="size-2.5" /></p>
                  <p className="text-[11px] font-extrabold">{bal}</p>
                  <p className="text-[6.5px] font-semibold text-slate">This month: {m}</p>
                </div>
              ))}
            </MCard>
          ))}
        </div>
      </MiniShell>
    );
  },
  beats: [
    { say: "Accounts shows every place you keep money, like cash, bank and UPI, with its balance today.", ms: 3000 },
    { say: "Tap Transfer to move money between your own accounts, for example cash into the bank.", at: "transfer", tap: true, then: (s) => ({ ...s, modal: "transfer" as const }) },
    { say: "Pick the amount, the account it leaves and the account it goes into. Tap Save.", at: "save-t", tap: true, then: (s) => ({ ...s, modal: null, moved: true, toast: "Entry saved" }) },
    { say: "Cash goes down and Bank goes up. A transfer is not income or expense, so the total stays the same.", at: "total", then: (s) => ({ ...s, toast: null }), ms: 3200 },
    { say: "Tap Account to add another account with its opening balance. The pencil edits one or turns it off.", at: "add-acc", tap: true, then: (s) => ({ ...s, modal: "account" as const }) },
    { say: "A balance is the opening balance plus money in, minus money out. It is worked out every time, so it can't drift.", ms: 3200, then: (s) => ({ ...s, modal: null }) },
  ],
});

/* ---------------- Money Manager: Budget tab ---------------- */

const moneyBudget = demo({
  title: "Money Manager: Budget",
  theme: "admin",
  initial: { modal: false, typed: false, added: false, toast: null as string | null },
  screen: (s) => {
    const rows: [string, string, string, number, "ink" | "warn" | "bad"][] = [
      ["Transport", "₹6,400", "₹8,000", 80, "ink"],
      ["Marketing", "₹9,800", "₹10,000", 98, "warn"],
      ["Packaging", "₹3,100", "₹2,500", 100, "bad"],
      ...(s.added ? [["Repairs", "₹0", "₹3,000", 0, "ink"] as [string, string, string, number, "ink"]] : []),
    ];
    return (
      <MiniShell
        role="accounts"
        active="Money Manager"
        title="Money Manager"
        sub={MONEY_SUB}
        action={<MBtn><Plus className="size-2.5" /> Add entry</MBtn>}
        toast={s.toast}
        overlay={
          s.modal ? (
            <MModal title="Monthly budget: Repairs" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-b">Save</MBtn></>}>
              <MField id="amount" label="Amount per month (₹)" value={s.typed ? "3,000" : ""} placeholder="0" focus={!s.typed} hint="Applies to every month. Spending is counted from the 1st to the last day of each month." />
            </MModal>
          ) : null
        }
      >
        <MMoneyTabs active="Budget" />
        <div className="mt-2 flex items-center gap-1.5">
          <span data-demo="period" className="rounded-full border border-line bg-white px-2.5 py-[3px] text-[7.5px] font-extrabold">‹ December 2026 ›</span>
          <MBtn id="cats" tone="light" className="ml-auto"><Settings2 className="size-2.5" /> Categories</MBtn>
        </div>
        <MCard id="total" className="mt-1.5 p-2.5">
          <p className="flex items-start justify-between">
            <span>
              <span className="block text-[6.5px] font-bold uppercase tracking-[0.1em] text-slate">Total monthly budget</span>
              <span className="block text-[12px] font-extrabold">₹60,000</span>
            </span>
            <MBtn tone="light">Change</MBtn>
          </p>
          <div className="mt-1.5"><MProgress pct={69} /></div>
          <p className="mt-1 text-[7.5px] font-bold">₹41,200 spent · ₹18,800 left</p>
        </MCard>
        <MCard className="mt-1.5">
          <p className="border-b border-line px-2.5 py-1.5 text-[8.5px] font-extrabold">By category</p>
          <div className="grid grid-cols-2">
            {rows.map(([n, spent, budget, pct, tone]) => (
              <div key={n} data-demo={`row-${n}`} className={`px-2.5 py-1.5 ${n === "Repairs" ? "demo-in" : ""}`}>
                <p className="flex justify-between text-[7.5px] font-extrabold">
                  {n} <span className={tone === "bad" ? "text-[#b3261e]" : ""}>{spent} <span className="font-semibold text-slate">/ {budget}</span></span>
                </p>
                <div className="mt-1"><MProgress pct={pct} tone={tone} /></div>
              </div>
            ))}
          </div>
          {!s.added && (
            <div className="border-t border-line p-2">
              <p className="mb-1 text-[6px] font-bold uppercase tracking-[0.1em] text-slate">Add a budget for</p>
              <div className="flex gap-1">
                {["Rent", "Salary", "Repairs", "Other"].map((c) => (
                  <span key={c} data-demo={`add-${c}`} className="inline-flex items-center gap-0.5 rounded-full border border-line px-2 py-[3px] text-[7px] font-bold"><Plus className="size-2" /> {c}</span>
                ))}
              </div>
            </div>
          )}
        </MCard>
      </MiniShell>
    );
  },
  beats: [
    { say: "Budget is how much you plan to spend each month, in total and per category.", at: "total", ms: 3000 },
    { say: "Each bar shows how much is used. Amber means close to the limit, red means over.", at: "row-Packaging", ms: 3000 },
    { say: "To add one, tap a category under Add a budget for.", at: "add-Repairs", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Type the amount per month.", at: "amount", then: (s) => ({ ...s, typed: true }) },
    { say: "Tap Save. The budget applies to every month.", at: "save-b", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Budget saved" }) },
    { say: "Use the arrows to check an earlier month. Categories adds or renames income and expense categories.", at: "cats", then: (s) => ({ ...s, toast: null }) },
  ],
});

/* ---------------- Money Manager: Repeat tab ---------------- */

const moneyRepeat = demo({
  title: "Money Manager: Repeat",
  theme: "admin",
  initial: { modal: false, on: false, added: false, paused: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Money Manager"
      title="Money Manager"
      sub={MONEY_SUB}
      action={<MBtn><Plus className="size-2.5" /> Add entry</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add entry" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-r">Save</MBtn></>}>
            <EntryForm amount="1,800" cat="Electricity & water" catId="Electricity & water" repeat={s.on} />
          </MModal>
        ) : null
      }
    >
      <MMoneyTabs active="Repeat" />
      <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[7px] font-semibold text-slate">
        Repeating entries are posted by themselves on their due date (checked every 15 minutes, and when you open Money Manager). Each date is posted only once.
      </p>
      <MCard className="mt-1.5">
        <p className="flex items-center justify-between border-b border-line px-2.5 py-1.5 text-[8.5px] font-extrabold">Repeating entries <MBtn id="add-r"><Plus className="size-2.5" /> Add</MBtn></p>
        {[
          ...(s.added ? [["Electricity & water", "Every month", "₹1,800", "next 14 Jan 2027", "new"]] : []),
          ["Rent", s.paused ? "Paused" : "Every month", "₹25,000", s.paused ? "next -" : "next 1 Jan 2027", "rent"],
          ["Salary", "Every month", "₹18,000", "next 31 Dec 2026", "salary"],
        ].map(([n, every, amt, next, id], i) => (
          <div key={id} className={`flex items-center gap-2 px-2.5 py-1.5 ${i ? "border-t border-line" : ""} ${id === "new" ? "demo-in" : ""}`}>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[8px] font-bold">{n} <MBadge tone={every === "Paused" ? "plain" : "ok"}>{every}</MBadge></span>
              <span className="block text-[6.5px] font-semibold text-slate">No note · {next}</span>
            </span>
            <span className="text-[8.5px] font-extrabold">{amt}</span>
            <MBtn id={id === "rent" ? "pause" : undefined} tone="light">{id === "rent" && s.paused ? "Resume" : "Pause"}</MBtn>
            <span data-demo={id === "rent" ? "del" : undefined}><Trash2 className="size-3" /></span>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Repeat holds rent, salary and other regular payments. Each one is posted by itself on its due date, only once.", ms: 3200 },
    { say: "Tap Add.", at: "add-r", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Fill in the entry as usual, then switch on Repeat this entry.", at: "repeat", tap: true, then: (s) => ({ ...s, on: true }) },
    { say: "Pick every week, month or year. The first one is dated on the date you chose.", at: "repeat" },
    { say: "Tap Save. The first entry is posted and the next one waits for its date.", at: "save-r", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Repeating entry set up" }) },
    { say: "Tap Pause to stop one for a while, and Resume to start it again.", at: "pause", tap: true, then: (s) => ({ ...s, toast: null, paused: true }) },
    { say: "The bin stops it for good. Entries it already posted stay in Records.", at: "del" },
  ],
});

/* ---------------- Returns ---------------- */

const returns = demo({
  title: "Goods returns",
  theme: "admin",
  initial: { modal: false, picked: false, units: 0, saved: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Goods returns"
      title="Goods returns"
      sub="When a customer brings watches back. Stock goes back up by itself."
      action={<MBtn id="record">+ Record return</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Record goods return" footer={<><span className="mr-auto self-center text-[10px] font-extrabold">Refund {s.units ? "₹8,600" : "₹0"}</span><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save return</MBtn></>}>
            {!s.picked ? (
              <>
                <p className="text-[8px] font-bold">Which sale?</p>
                <div data-demo="sale" className="mt-1 flex justify-between rounded-lg border border-line px-2.5 py-2 text-[8px] font-bold">#1003 · Time Zone Resellers <span>₹13,200</span></div>
                <div className="mt-1 flex justify-between rounded-lg border border-line px-2.5 py-2 text-[8px] font-bold">#1002 · Sana Khan <span>₹6,899</span></div>
              </>
            ) : (
              <div className="demo-in">
                <p className="text-[8px] font-bold">What came back?</p>
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-line p-2">
                  <MThumb src={IMG.chrono} size={24} />
                  <span className="flex-1 text-[8px] font-bold">Chrono 43 · sold 1</span>
                  <span data-demo="units" className="rounded-md border border-line px-2 py-0.5 text-[8.5px] font-bold">{s.units}</span>
                  <span className="text-[7.5px]">→ Warehouse 3</span>
                </div>
              </div>
            )}
          </MModal>
        ) : null
      }
    >
      <MCard>
        {s.saved ? (
          <p className="demo-in flex justify-between px-3 py-2.5 text-[8.5px] font-bold">Return #R1 · Sale #1003 · Chrono 43 × 1 <span>₹8,600</span></p>
        ) : (
          <p className="px-3 py-4 text-center text-[8.5px] font-bold">No returns in this period</p>
        )}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Tap Record return when a customer brings something back.", at: "record", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Find the sale by number, name or mobile and tap it.", at: "sale", tap: true, then: (s) => ({ ...s, picked: true }) },
    { say: "Set how many came back and which warehouse they go into. You can't return more than was sold.", at: "units", then: (s) => ({ ...s, units: 1 }) },
    { say: "Tap Save return. Stock goes back up by itself. A paid sale's refund is recorded in Money Manager.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, saved: true, toast: "Return #R1 saved" }) },
  ],
});

/* ---------------- Payment modes ---------------- */

const paymentModes = demo({
  title: "Payment modes",
  theme: "admin",
  initial: { card: true, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell role="accounts" active="Payment modes" title="Payment modes" sub="How customers pay. Each mode pays into a Money Manager account." toast={s.toast}>
      <MCard className="w-[360px]">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 border-b border-line p-2">
          <MField id="new" label="" value={s.added ? "" : "Cheque"} placeholder="New mode, e.g. Cheque" />
          <MField label="" value={s.added ? "" : "Bank account"} placeholder="Pays into…" />
          <MBtn id="add" className="self-end"><Plus className="size-2.5" /> Add</MBtn>
        </div>
        {[["Cash", true, "Cash in hand"], ["UPI", true, "UPI wallet"], ["Bank transfer", true, "Bank account"], ["Card", s.card, "Bank account"], ...(s.added ? [["Cheque", true, "Bank account"]] : [])].map(([n, on, acc]) => (
          <div key={n as string} className={`flex items-center gap-2 px-3 py-1.5 ${n === "Cheque" ? "demo-in" : ""}`}>
            <MToggle on={on as boolean} id={n === "Card" ? "card" : undefined} />
            <span className="flex-1"><span className="block text-[8.5px] font-bold">{n}</span><span className="text-[6.5px] text-slate">{on ? "On" : "Off"}</span></span>
            <span data-demo={n === "UPI" ? "acc" : undefined} className="w-[110px] rounded-md border border-line px-2 py-1 text-[7.5px] font-semibold">{acc}</span>
            <Pencil className="size-2.5" />
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Every way customers pay, and the Money Manager account each one pays into.", at: "acc", ms: 3000 },
    { say: "Type a new mode, pick the account it pays into and tap Add.", at: "add", tap: true, then: (s) => ({ ...s, added: true, toast: "Cheque added" }) },
    { say: "Switch a mode off to hide it from new sales. Old sales still show it.", at: "card", tap: true, then: (s) => ({ ...s, card: false, toast: null }) },
  ],
});

/* ---------------- Help page ---------------- */

const HELP_CHIPS: Record<Role, string[]> = {
  super: ["Home", "Customers", "Sales", "Goods returns", "Money Manager", "Payment modes", "Who's online", "Access codes", "Team logins", "Login history", "Settings", "Products", "Stock", "Warehouses", "Categories & brands", "Change password", "Forgot password", "Help", "What customers see"],
  staff: ["Home", "Products", "Stock", "Warehouses", "Categories & brands", "Change password", "Forgot password", "Help", "What customers see"],
  accounts: ["Home", "Sales", "Customers", "Goods returns", "Money Manager", "Payment modes", "Change password", "Forgot password", "Help", "What customers see"],
};
const ROLE_PANEL: Record<Role, string> = { super: "Super Admin", staff: "Staff", accounts: "Accounts" };

const helpPage = (role: Role) => {
  const target = role === "staff" ? "Products" : "Sales";
  const chapters = HELP_CHIPS[role].length - 1;
  return demo({
    title: "Help",
    theme: "admin",
    initial: { jumped: false, guide: false },
    screen: (s) => (
      <MiniShell
        role={role}
        active="Help"
        title="Help"
        sub={`Everything you can do in the ${ROLE_PANEL[role]} panel, page by page.`}
        action={<MBtn id="guide"><Play className="size-2.5" /> Play the short guide</MBtn>}
        overlay={
          s.guide ? (
            <div className="demo-pop w-full max-w-[340px] rounded-[14px] bg-ink p-3 text-paper">
              <p className="flex items-center justify-between text-[6.5px] font-bold uppercase tracking-[0.14em] text-sky">How to use · 1 of {chapters} <span className="text-[7.5px] normal-case tracking-normal text-mist">Skip guide</span></p>
              <p className="mt-0.5 text-[11px] font-extrabold">Home</p>
              <div className="mt-1.5 flex gap-1">
                {HELP_CHIPS[role].slice(0, 4).map((c, i) => (
                  <span key={c} className={`rounded-full px-2 py-[3px] text-[6.5px] font-bold ${i === 0 ? "bg-paper text-ink" : "bg-ink-2 text-mist"}`}>{c}</span>
                ))}
              </div>
              <div className="mt-2 flex h-[80px] items-center justify-center rounded-lg bg-ink-2">
                <span className="flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 text-[7.5px] font-extrabold text-ink"><Play className="size-2.5" /> Watch: Home</span>
              </div>
              <p className="mt-2 flex justify-end"><span className="rounded-full bg-paper px-2.5 py-1 text-[7.5px] font-bold text-ink">Next: {HELP_CHIPS[role][1]} →</span></p>
            </div>
          ) : null
        }
      >
        {!s.jumped ? (
          <MCard className="demo-fade p-2.5">
            <p className="text-[9px] font-extrabold">Jump to a page</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {HELP_CHIPS[role].map((c) => (
                <span key={c} data-demo={c === target ? "chip" : undefined} className="rounded-full border border-line bg-paper px-2 py-[3px] text-[7px] font-bold">{c}</span>
              ))}
            </div>
          </MCard>
        ) : (
          <div className="demo-in">
            <div className="rounded-[12px] border border-[#cfe0ff] bg-[#eef4ff] p-2.5">
              <p className="text-[6px] font-bold uppercase tracking-[0.14em] text-[#2b5fb3]">How it works</p>
              <p className="text-[10px] font-extrabold">{target}</p>
              <div className="mt-1.5 grid grid-cols-[1.1fr_1fr] gap-2">
                <div data-demo="video" className="overflow-hidden rounded-lg border border-line bg-white">
                  <div className="flex h-[78px] items-center justify-center bg-paper">
                    <span className="flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[7.5px] font-extrabold text-paper"><Play className="size-2.5" /> Watch: {target}</span>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <span className="h-1 flex-1 rounded-full bg-ink" />
                    <span className="h-1 flex-1 rounded-full bg-line" />
                    <span className="h-1 flex-1 rounded-full bg-line" />
                    <span className="ml-1 flex gap-0.5">
                      {["‹", "›"].map((a) => <span key={a} className="flex size-3.5 items-center justify-center rounded-full bg-paper text-[7px] font-bold">{a}</span>)}
                    </span>
                  </div>
                </div>
                <ol className="flex flex-col gap-1">
                  {[1, 2, 3].map((n) => (
                    <li key={n} className="flex items-center gap-1.5 rounded-md bg-white px-1.5 py-1">
                      <span className="flex size-3 items-center justify-center rounded-full bg-ink text-[6px] font-extrabold text-paper">{n}</span>
                      <span className="h-1 flex-1 rounded-full bg-line" />
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <p data-demo="open" className="mt-1.5 inline-flex items-center gap-1 px-1 text-[8px] font-bold">Open {target} <ArrowRight className="size-2.5" /></p>
          </div>
        )}
      </MiniShell>
    ),
    beats: [
      { say: "Help explains every page of your panel, each with a short video and the steps in words.", ms: 3000 },
      { say: `Tap a page name to jump to it. Tap ${target}.`, at: "chip", tap: true, then: (s) => ({ ...s, jumped: true }) },
      { say: "Tap the video to play or pause it. The arrows go one step back or forward.", at: "video", ms: 3000 },
      { say: `Open ${target} takes you straight to that page.`, at: "open" },
      { say: "Play the short guide replays the tour you saw on your first sign-in, one chapter per page.", at: "guide", tap: true, then: (s) => ({ ...s, guide: true }) },
      { say: "Every page also has a How this page works button at the top with the same video and steps.", ms: 3000, then: (s) => ({ ...s, guide: false }) },
    ],
  });
};

/* ---------------- Change password ---------------- */

const password = (role: Role) =>
  demo({
    title: "Change password",
    theme: "admin",
    initial: { open: false, typed: 0, toast: null as string | null },
    screen: (s) => (
      <MiniShell
        role={role}
        menu
        active="Home"
        title={`Hello, ${NAME[role]}`}
        sub={role === "staff" ? "Products, photos and stock for all warehouses." : role === "accounts" ? "Record sales and returns, and keep the books." : "Everything at a glance."}
        toast={s.toast}
        overlay={
          s.open ? (
            <MModal title="Change password">
              <div className="flex flex-col gap-1.5">
                <MField id="cur" label="Current password" value={s.typed >= 1 ? "••••••••" : ""} focus={s.typed === 0} />
                <MField id="new" label="New password" value={s.typed >= 2 ? "••••••••••••" : ""} hint="At least 12 characters." />
                <MField label="New password again" value={s.typed >= 2 ? "••••••••••••" : ""} />
                <MToggle id="others" on label="Log out my other devices" />
              </div>
              <div className="mt-2.5 flex justify-end gap-1.5">
                <MBtn tone="light">Cancel</MBtn>
                <MBtn id="save">Change password</MBtn>
              </div>
            </MModal>
          ) : null
        }
      >
        <Quick items={role === "staff" ? ["Add product", "Add stock"] : ["Record sale", "Record return", "Add expense"]} />
      </MiniShell>
    ),
    beats: [
      { say: "Change password is at the bottom of the menu. On a phone, tap the menu button (or More) first.", at: "menu-Change password", tap: true, then: (s) => ({ ...s, open: true }) },
      { say: "Type the password you use now.", at: "cur", then: (s) => ({ ...s, typed: 1 }) },
      { say: "Type the new password twice. Use at least 12 characters that are hard to guess.", at: "new", then: (s) => ({ ...s, typed: 2 }) },
      { say: "Leave Log out my other devices on, so any other phone or computer must sign in again.", at: "others" },
      { say: "Tap Change password. Next time you sign in, use the new one.", at: "save", tap: true, then: (s) => ({ ...s, open: false, toast: "Password changed" }) },
      role === "super"
        ? { say: "You can also change it in Settings, under Your login.", at: "nav-Settings", then: (s) => ({ ...s, toast: null }) }
        : { say: "Forgot your password? Tap Forgot password? on the sign-in page, or ask the Super Admin.", ms: 3000, then: (s) => ({ ...s, toast: null }) },
    ],
  });

/* ---------------- Customer side ---------------- */

export const customerDemo = demo({
  title: "Browse and enquire",
  theme: "customer",
  initial: { brand: null as string | null, tab: "All", list: [] as string[], product: false, qty: null as number | null, side: false, wa: false, toast: null as string | null },
  screen: (s) => (
    <MiniCatalogue
      listCount={s.list.length}
      inList={s.list}
      brand={s.brand}
      tab={s.tab}
      toast={s.toast}
      overlay={
        s.product ? (
          <div className="demo-pop flex w-[440px] gap-3 rounded-[16px] border border-line-dark bg-ink p-3">
            <img src={IMG.field} alt="" className="size-[150px] rounded-[12px] object-cover" />
            <div className="flex-1">
              <p className="text-[7px] font-bold tracking-[0.14em] text-sky">NORTHLINE</p>
              <p className="text-[14px] font-extrabold">Field 42</p>
              <p className="text-[7.5px] text-slate">Code VK-2210</p>
              <p className="mt-1.5 text-[15px] font-extrabold">₹6,100</p>
              <div className="mt-2 flex items-center justify-between rounded-lg border border-line-dark p-2">
                <span className="text-[8px] font-bold">Quantity <span className="text-slate">(optional)</span></span>
                <MQty value={s.qty} idPrefix="q" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <span data-demo="add-list" className="rounded-full border border-line-dark py-1.5 text-center text-[8px] font-bold">Add to my list</span>
                <span className="inline-flex items-center justify-center gap-1 rounded-full bg-paper py-1.5 text-[8px] font-bold text-ink"><MessageCircle className="size-2.5" /> WhatsApp</span>
              </div>
            </div>
          </div>
        ) : s.wa ? (
          <div className="demo-pop w-[300px] overflow-hidden rounded-[14px] bg-[#efeae2] text-ink">
            <div className="flex items-center gap-2 bg-[#1f2c33] px-3 py-2 text-paper">
              <span className="flex size-5 items-center justify-center rounded-full bg-paper text-[7px] font-extrabold text-ink">VK</span>
              <span className="text-[9px] font-bold">VK Watches</span>
            </div>
            <div data-demo="wa-msg" className="m-2.5 ml-auto w-[240px] rounded-lg bg-[#d9fdd3] p-2 text-[7.5px] leading-snug">
              Hi VK Watches, I&apos;d like to enquire about these 2 watches:<br />
              1. <b>Northline Field 42</b> (VK-2210)<br />&nbsp;&nbsp;₹6,100 × 2 = ₹12,200<br />&nbsp;&nbsp;vkwatches.in/catalogue?p=VK-2210<br />
              2. <b>Vantage Panda Chrono 40</b> (VK-5120)<br />&nbsp;&nbsp;₹8,600 · quantity not decided<br />&nbsp;&nbsp;vkwatches.in/catalogue?p=VK-5120<br />
              Name: Rahul Sharma
            </div>
            <div className="flex items-center gap-1.5 bg-[#f0f2f5] px-2.5 py-1.5">
              <span className="flex-1 rounded-full bg-white px-2 py-1 text-[7px] text-slate">Message</span>
              <span data-demo="wa-send" className="flex size-5 items-center justify-center rounded-full bg-[#00a884] text-white"><ArrowRight className="size-2.5" /></span>
            </div>
          </div>
        ) : null
      }
      side={
        s.side ? (
          <div className="flex h-full flex-col">
            <p className="text-[12px] font-extrabold">My list</p>
            <p className="text-[7.5px] text-mist">2 watches</p>
            {[["Field 42", IMG.field, 2], ["Panda Chrono 40", IMG.chrono, null]].map(([n, img, q]) => (
              <div key={n as string} className="mt-1.5 flex items-center gap-2 rounded-lg border border-line-dark bg-ink p-1.5">
                <MThumb src={img as string} size={30} />
                <span className="flex-1 text-[8.5px] font-bold">{n}</span>
                <MQty value={q as number | null} idPrefix={`l-${n}`} />
              </div>
            ))}
            <p className="mt-2 text-[7px] text-mist">Quantity is optional. Set it for watches you know you want, leave the rest empty.</p>
            <div className="mt-auto">
              <p className="flex justify-between text-[8px] font-semibold text-mist">Estimated total, 2 pieces <span className="text-[10px] font-extrabold text-paper">₹12,200</span></p>
              <span data-demo="send" className="mt-1.5 flex items-center justify-center gap-1 rounded-full bg-paper py-2 text-[8.5px] font-bold text-ink">
                <MessageCircle className="size-2.5" /> Send list on WhatsApp
              </span>
            </div>
          </div>
        ) : null
      }
    />
  ),
  beats: [
    { say: "Welcome to the catalogue. Brands are at the top, categories below, and every watch shows your price.", ms: 3000 },
    { say: "Tap a brand to see only its watches.", at: "brand-Northline", tap: true, then: (s) => ({ ...s, brand: "Northline" }) },
    { say: "Pick a category to narrow it down: Unisex, Men, Women or Premium Range. You can also search by name or code.", at: "cat-Men", tap: true, then: (s) => ({ ...s, tab: "Men" }) },
    { say: "Tap a watch to see its photos, details and price.", at: "card-w2", tap: true, then: (s) => ({ ...s, product: true }) },
    { say: "Quantity is optional. Tap + if you know how many you want.", at: "q-plus", tap: true, then: (s) => ({ ...s, qty: 2 }) },
    { say: "Tap Add to my list. WhatsApp sends just this watch instead.", at: "add-list", tap: true, then: (s) => ({ ...s, product: false, list: ["w2"], toast: "Field 42 added to your list" }) },
    { say: "Tap All brands to see every brand again.", at: "brand-All brands", tap: true, then: (s) => ({ ...s, toast: null, brand: null }) },
    { say: "Or tap + on any watch to add it straight to your list.", at: "add-w3", tap: true, then: (s) => ({ ...s, list: ["w2", "w3"], toast: "Panda Chrono 40 added to your list" }) },
    { say: "Your list button shows how many you've picked. Tap it.", at: "list-btn", tap: true, then: (s) => ({ ...s, toast: null, side: true }) },
    { say: "Change quantities or remove watches, then tap Send list on WhatsApp.", at: "send", tap: true, then: (s) => ({ ...s, side: false, wa: true }) },
    { say: "WhatsApp opens with every watch, code, price, quantity and link typed for you. Just press send.", at: "wa-send", ms: 3600 },
    { say: "The clock shows the time left in your 2-hour visit. Tap Log out when you're done.", at: "timer", then: (s) => ({ ...s, wa: false }), ms: 3200 },
  ],
});

/* ---------------- index ---------------- */

const BY_SLUG: Record<string, AnyDemo> = {
  customers,
  money,
  "money-records": moneyRecords,
  "money-stats": moneyStats,
  "money-accounts": moneyAccounts,
  "money-budget": moneyBudget,
  "money-repeat": moneyRepeat,
  online,
  codes,
  team,
  forgot: forgotDemo,
  history,
  settings,
  products,
  stock,
  warehouses,
  categories,
  sales,
  returns,
  "payment-modes": paymentModes,
};

const PER_ROLE: Record<string, Record<Role, AnyDemo>> = {
  home: { super: homeSuper, staff: homeStaff, accounts: homeAccounts },
  help: { super: helpPage("super"), staff: helpPage("staff"), accounts: helpPage("accounts") },
  password: { super: password("super"), staff: password("staff"), accounts: password("accounts") },
};

/** The walkthrough for a help key (page slug, Money tab key, "help" or "password") as this role sees it. */
export function demoFor(slug: string, role: Role): AnyDemo | null {
  return PER_ROLE[slug]?.[role] ?? BY_SLUG[slug] ?? null;
}
