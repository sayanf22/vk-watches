/* eslint-disable @next/next/no-img-element -- tiny static tutorial images */
/**
 * Walkthrough scripts: one short "video" per admin page plus the customer side.
 * Each runs on a small copy of the real screen (see mini.tsx).
 */
import { ArrowRight, Check, Eye, ImagePlus, MessageCircle, Plus } from "lucide-react";
import type { Role } from "@/lib/admin/db";
import { demo, type AnyDemo } from "./DemoPlayer";
import { IMG, MBadge, MBtn, MCard, MField, MiniCatalogue, MiniShell, MModal, MQty, MSeg, MThumb, MToggle } from "./mini";

/* ---------------- Home ---------------- */

const home = (role: Role) =>
  role === "super"
    ? demo({
        title: "Home",
        theme: "admin",
        initial: { tap: false },
        screen: (s) => (
          <MiniShell active={s.tap ? "Money Manager" : "Home"} title="Hello, Jash" sub="Everything at a glance.">
            <div data-demo="stats" className="grid grid-cols-4 gap-2">
              {[["Sales today", "₹13,200"], ["Not paid", "₹4,200"], ["Customers online", "3"], ["New customers", "2"]].map(([k, v], i) => (
                <div key={k} className={`rounded-[12px] border p-2.5 ${i === 0 ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
                  <p className={`text-[6.5px] font-bold uppercase tracking-[0.1em] ${i === 0 ? "text-mist" : "text-slate"}`}>{k}</p>
                  <p className="mt-1 text-[14px] font-extrabold">{v}</p>
                </div>
              ))}
            </div>
            <div data-demo="money" className="mt-2.5 flex items-center gap-2 rounded-[12px] border border-line bg-white px-3 py-2">
              <span className="flex size-6 items-center justify-center rounded-lg bg-ink text-paper"><Check className="size-3" /></span>
              <span className="flex-1">
                <span className="block text-[6.5px] font-bold uppercase tracking-[0.1em] text-slate">Money in all accounts</span>
                <span className="block text-[12px] font-extrabold">₹1,48,200</span>
              </span>
              <ArrowRight className="size-3" />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <MCard id="sales" className="p-2.5">
                <p className="text-[9px] font-extrabold">Latest sales</p>
                {["Time Zone Resellers · ₹13,200", "Sana Khan · ₹6,899", "Mehta Watch House · ₹11,600"].map((r) => (
                  <p key={r} className="mt-1.5 border-t border-line pt-1.5 text-[7.5px] font-semibold">{r}</p>
                ))}
              </MCard>
              <MCard id="running" className="p-2.5">
                <p className="text-[9px] font-extrabold">Running out</p>
                {[["Pulse Pro", "Sold out"], ["Luna 34", "1 left"], ["Atlas 36", "2 left"]].map(([n, b]) => (
                  <p key={n} className="mt-1.5 flex justify-between border-t border-line pt-1.5 text-[7.5px] font-semibold">
                    {n} <MBadge tone={b === "Sold out" ? "dark" : "warn"}>{b}</MBadge>
                  </p>
                ))}
              </MCard>
            </div>
          </MiniShell>
        ),
        beats: [
          { say: "Home shows what needs you today. The menu on the left opens every part of the panel.", ms: 3000 },
          { say: "The boxes: today's sales, what customers still owe, customers online and new customers this month.", at: "stats" },
          { say: "Latest sales and watches that are running out are listed below.", at: "running" },
          { say: "Money in all accounts opens Money Manager. Tap it.", at: "money", tap: true, then: () => ({ tap: true }) },
        ],
      })
    : demo({
        title: "Home",
        theme: "admin",
        initial: {},
        screen: () => (
          <MiniShell role={role} active="Home" title={role === "staff" ? "Hello, Ravi" : "Hello, Priya"} sub={role === "staff" ? "Products, photos and stock for all 3 warehouses." : "Record sales and goods returns."}>
            <div className="grid grid-cols-2 gap-2">
              <div data-demo="qa1" className="flex items-center gap-2 rounded-[12px] bg-ink p-3 text-paper">
                <span className="flex size-6 items-center justify-center rounded-lg bg-ink-3"><Plus className="size-3" /></span>
                <span className="text-[10px] font-extrabold">{role === "staff" ? "Add product" : "Record sale"}</span>
              </div>
              <div data-demo="qa2" className="flex items-center gap-2 rounded-[12px] border border-line bg-white p-3">
                <span className="flex size-6 items-center justify-center rounded-lg bg-paper"><Plus className="size-3" /></span>
                <span className="text-[10px] font-extrabold">{role === "staff" ? "Add stock" : "Record return"}</span>
              </div>
            </div>
            <div data-demo="stats" className="mt-2.5 grid grid-cols-4 gap-2">
              {(role === "staff" ? [["Products", "16"], ["Units", "104"], ["Low", "2"], ["Sold out", "3"]] : [["Sales today", "₹13,200"], ["Cash", "₹8,600"], ["UPI", "₹4,600"], ["Returns", "0"]]).map(([k, v], i) => (
                <div key={k} className={`rounded-[12px] border p-2.5 ${i === (role === "staff" ? 3 : 0) ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
                  <p className="text-[6.5px] font-bold uppercase tracking-[0.1em] opacity-70">{k}</p>
                  <p className="mt-1 text-[14px] font-extrabold">{v}</p>
                </div>
              ))}
            </div>
          </MiniShell>
        ),
        beats: [
          { say: "Your Home page. The menu on the left only shows the pages you need.", ms: 2800 },
          { say: role === "staff" ? "The big buttons start your most common jobs: add a product or add stock." : "The big buttons start your most common jobs: record a sale or a return.", at: "qa1" },
          { say: role === "staff" ? "These boxes count products, units, low stock and sold-out watches." : "These boxes show today's sales, split by payment mode, and returns.", at: "stats" },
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
      <MSeg items={["Customers 2", "Team 2"]} active="Customers 2" />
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
  initial: { shown: false, modal: false, code: "VKW-RS26", toast: null as string | null },
  screen: (s) => (
    <MiniShell
      active="Access codes"
      title="Access codes"
      sub="Each customer type has its own code and sees only its own prices."
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal title="New code for Resellers" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-code">Save code</MBtn></>}>
            <MField label="New code" value="VKRS-7HQ2" />
            <p className="mt-2 rounded-md bg-paper px-2 py-1.5 text-[7.5px] font-semibold text-slate">The old code stops working straight away.</p>
          </MModal>
        ) : null
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {[["Wholesalers", "VKW-WS26", "₹6,200"], ["Resellers", s.code, "₹7,400"], ["Normal users", "VKW-NU26", "₹8,999"]].map(([t, c, p]) => (
          <MCard key={t} className="p-2.5">
            <p className="text-[10px] font-extrabold">{t}</p>
            <div className="mt-2 flex items-center justify-between rounded-lg bg-paper px-2 py-2">
              <span className="font-display text-[9px] tracking-[0.12em]">{s.shown ? c : "••••-••••"}</span>
              <span className="flex gap-1">
                <span data-demo={t === "Resellers" ? "eye" : undefined}><Eye className="size-3" /></span>
                <span data-demo={t === "Resellers" ? "copy" : undefined} className="text-[7px] font-bold">Copy</span>
              </span>
            </div>
            <p className="mt-1.5 text-[7px] text-slate">Example watch: {p}</p>
            <MBtn id={t === "Resellers" ? "change" : undefined} tone="light" className="mt-2 w-full">Change code</MBtn>
          </MCard>
        ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Three codes: one each for wholesalers, resellers and normal users. Each shows only its own prices.", ms: 3000 },
    { say: "Tap the eye to see a code.", at: "eye", tap: true, then: (s) => ({ ...s, shown: true }) },
    { say: "Tap Copy, then paste it into WhatsApp for that customer.", at: "copy", tap: true, then: (s) => ({ ...s, toast: "Code copied" }) },
    { say: "Code shared with the wrong person? Tap Change code.", at: "change", tap: true, then: (s) => ({ ...s, toast: null, modal: true }) },
    { say: "We suggest a new code. Save it and the old one stops working.", at: "save-code", tap: true, then: (s) => ({ ...s, modal: false, code: "VKRS-7HQ2", toast: "Code changed" }) },
  ],
});

/* ---------------- Team ---------------- */

const team = demo({
  title: "Team logins",
  theme: "admin",
  initial: { modal: false, typed: 0, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      active="Team logins"
      title="Team logins"
      sub="Logins for staff (products, stock) and accounts (sales, returns)."
      action={<MBtn id="add-login"><Plus className="size-2.5" /> Add login</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal title="Add login" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save-login">Add login</MBtn></>}>
            <MSeg items={["Staff · products & stock", "Accounts · sales"]} active="Staff · products & stock" />
            <div className="mt-2 flex flex-col gap-1.5">
              <MField id="f-name" label="Name" value={s.typed >= 1 ? "Sameer" : ""} placeholder="e.g. Ravi" focus={s.typed === 0} />
              <MField id="f-id" label="Login ID" value={s.typed >= 2 ? "sameer" : ""} placeholder="e.g. ravi" focus={s.typed === 1} />
              <MField label="Password" value="k7mp2wqa" />
            </div>
          </MModal>
        ) : null
      }
    >
      <MCard>
        {[["Ravi", "Staff", "staff"], ["Priya", "Accounts", "accounts"], ...(s.added ? [["Sameer", "Staff", "sameer"]] : [])].map(([n, r, id], i) => (
          <div key={n} className={`flex items-center gap-2 px-3 py-2 ${i ? "border-t border-line" : ""} ${n === "Sameer" ? "demo-in" : ""}`}>
            <span className="flex size-5 items-center justify-center rounded-full bg-paper text-[8px] font-extrabold">{n[0]}</span>
            <span className="flex-1">
              <span className="flex items-center gap-1 text-[9px] font-bold">{n} <MBadge tone={r === "Staff" ? "accent" : "warn"}>{r}</MBadge></span>
              <span className="block text-[7px] text-slate">Login ID: {id}</span>
            </span>
            <MBtn tone="light">New password</MBtn>
            <MBtn tone="light">Edit</MBtn>
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Your team's logins. Staff manage products and stock; accounts record sales and returns.", ms: 2800 },
    { say: "Tap Add login.", at: "add-login", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Pick Staff or Accounts and type their name.", at: "f-name", then: (s) => ({ ...s, typed: 1 }) },
    { say: "Choose a login ID. We make a password for you to share with them.", at: "f-id", then: (s) => ({ ...s, typed: 2 }) },
    { say: "Tap Add login. Share the ID and password in person or on WhatsApp.", at: "save-login", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Login made for Sameer" }) },
    { say: "They sign in with their ID and password. New password and Edit are on each row.", at: "nav-Team logins", then: (s) => ({ ...s, toast: null }) },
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
  initial: { phone: "8169506665", focus: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell active="Settings" title="Settings" sub="Contact details on the website and your own login." toast={s.toast}>
      <div className="grid grid-cols-2 gap-2">
        <MCard className="p-3">
          <p className="mb-2 text-[9.5px] font-extrabold">Contact on the website</p>
          <div className="flex flex-col gap-1.5">
            <MField id="phone" label="Phone number" value={s.phone} focus={s.focus} />
            <MField label="WhatsApp link" value="https://wa.me/qr/TPQF6CLLGKROD1" />
            <MField id="wa-num" label="WhatsApp number for enquiries" value="8169506665" />
          </div>
          <div className="mt-2 flex justify-end"><MBtn id="save">Save contact details</MBtn></div>
        </MCard>
        <MCard className="p-3">
          <p className="mb-2 text-[9.5px] font-extrabold">Your login</p>
          <div className="flex flex-col gap-1.5">
            <MField label="Login email" value="vkwatches8@gmail.com" />
            <MField label="Current password" value="••••••••" />
            <MField label="New password" placeholder="" />
          </div>
          <div className="mt-2 flex justify-end"><MBtn>Change password</MBtn></div>
        </MCard>
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "The phone number is shown in the website footer. Tap it to change it.", at: "phone", then: (s) => ({ ...s, focus: true, phone: "9000012345" }) },
    { say: "The WhatsApp number receives customers' watch and list enquiries.", at: "wa-num" },
    { say: "Tap Save. The website shows the new details straight away.", at: "save", tap: true, then: (s) => ({ ...s, focus: false, toast: "Contact details saved" }) },
  ],
});

/* ---------------- Products ---------------- */

const products = demo({
  title: "Products",
  theme: "admin",
  initial: { modal: false, photo: false, typed: 0, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="staff"
      active="Products"
      title="Products"
      sub="Add watches with photos and the 3 prices."
      action={<MBtn id="add">+ Add product</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add product" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Add product</MBtn></>}>
            <p className="text-[8px] font-bold">Photos</p>
            <div className="mt-1 flex gap-1.5">
              {s.photo && <span className="demo-pop"><MThumb src={IMG.band} size={42} /></span>}
              <span data-demo="photo" className="flex size-[42px] flex-col items-center justify-center rounded-md border border-dashed border-line text-[6.5px] font-bold text-slate">
                <ImagePlus className="size-3" /> Add photos
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <MField id="name" label="Watch name" value={s.typed >= 1 ? "Band 3" : ""} placeholder="e.g. Heritage Diver 41" />
              <MField label="Product code" value="VK-6001" />
              <MField label="Brand" value={s.typed >= 1 ? "Meridian" : "Pick a brand"} />
              <MField label="Category" value={s.typed >= 1 ? "Smart" : "Pick a category"} />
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
        {[...(s.added ? [["Band 3", "Meridian · Smart", IMG.band, "New"]] : []), ["Pulse S", "Meridian · Smart", IMG.smart, "26 in stock"], ["Panda Chrono 40", "Vantage · Men", IMG.chrono, "7 in stock"], ["Petite 32", "Aurel · Women", IMG.classic, "6 in stock"]]
          .slice(0, 3)
          .map(([n, sub, img, b]) => (
            <MCard key={n} className={`flex gap-2 p-2 ${n === "Band 3" ? "demo-in" : ""}`}>
              <MThumb src={img} size={44} />
              <span className="min-w-0">
                <span className="block text-[9px] font-extrabold">{n}</span>
                <span className="block text-[7px] text-slate">{sub}</span>
                <MBadge tone={b === "New" ? "accent" : "ok"}>{b}</MBadge>
              </span>
            </MCard>
          ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Every watch in the catalogue. Tap Add product to add a new one.", at: "add", tap: true, then: (s) => ({ ...s, modal: true }) },
    { say: "Add up to 8 photos. The first is the cover. Square photos with the watch in the middle look best.", at: "photo", tap: true, then: (s) => ({ ...s, photo: true }) },
    { say: "Type the name, then pick the brand and category.", at: "name", then: (s) => ({ ...s, typed: 1 }) },
    { say: "Enter all 3 prices. Each customer type only ever sees its own price.", at: "prices", then: (s) => ({ ...s, typed: 2 }) },
    { say: "Tap Add product. Customers can see it straight away, with a NEW badge for 7 days.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, added: true, toast: "Product added" }) },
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
    <MiniShell role="staff" active="Categories & brands" title="Categories & brands" sub="Customers filter the catalogue by these." toast={s.toast}>
      <div className="grid grid-cols-2 gap-2">
        {[["Categories", ["Men", "Women", "Unisex", "Smart"]], ["Brands", ["Aurel", "Kairos", "Meridian", "Northline"]]].map(([t, list]) => (
          <MCard key={t as string}>
            <p className="border-b border-line px-3 py-2 text-[9.5px] font-extrabold">{t as string}</p>
            <div className="flex gap-1.5 border-b border-line p-2">
              <div className="flex-1"><MField id={t === "Categories" ? "new" : undefined} label="" value={t === "Categories" && s.typed && !s.added ? "Couple" : ""} placeholder={t === "Categories" ? "e.g. Couple watches" : "e.g. Titan"} focus={t === "Categories" && !s.added} /></div>
              <MBtn id={t === "Categories" ? "add" : undefined} className="h-[22px] self-end">+ Add</MBtn>
            </div>
            {[...(list as string[]), ...(t === "Categories" && s.added ? ["Couple"] : [])].map((n) => (
              <p key={n} className={`flex justify-between px-3 py-1 text-[8px] font-bold ${n === "Couple" ? "demo-in" : ""}`}>
                {n} <span className="text-[7px] font-semibold text-slate">{n === "Couple" ? 0 : 3} products</span>
              </p>
            ))}
          </MCard>
        ))}
      </div>
    </MiniShell>
  ),
  beats: [
    { say: "Categories become the tabs customers tap. Brands become the brand filter.", ms: 2800 },
    { say: "Type a new category.", at: "new", then: (s) => ({ ...s, typed: true }) },
    { say: "Tap Add. It shows to customers once a product uses it.", at: "add", tap: true, then: (s) => ({ ...s, added: true, toast: "Couple added" }) },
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

/* ---------------- Money Manager ---------------- */

const money = demo({
  title: "Money Manager",
  theme: "admin",
  initial: { tab: "Records", modal: false, cat: false, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell
      role="accounts"
      active="Money Manager"
      title="Money Manager"
      sub="Money in, money out, and what is in each account."
      action={<MBtn id="add">+ Add entry</MBtn>}
      toast={s.toast}
      overlay={
        s.modal ? (
          <MModal wide title="Add entry" footer={<><MBtn tone="light">Cancel</MBtn><MBtn id="save">Save</MBtn></>}>
            <MSeg items={["Expense", "Income", "Transfer"]} active="Expense" />
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <MField label="Amount (₹)" value="2,400" />
              <MField label="Paid from account" value="Cash in hand" />
            </div>
            <p className="mt-2 text-[7.5px] font-bold">Category</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {["Rent", "Transport", "Marketing", "Packaging"].map((c) => (
                <span key={c} data-demo={c === "Transport" ? "cat" : undefined} className={`rounded-full border px-2 py-[3px] text-[7.5px] font-bold ${s.cat && c === "Transport" ? "border-ink bg-ink text-paper" : "border-line"}`}>{c}</span>
              ))}
            </div>
          </MModal>
        ) : null
      }
    >
      <span className="inline-flex gap-0.5 rounded-full border border-line bg-white p-0.5">
        {["Records", "Stats", "Accounts", "Budget", "Repeat"].map((t) => (
          <span key={t} data-demo={`tab-${t}`} className={`rounded-full px-2 py-[3px] text-[7.5px] font-bold ${s.tab === t ? "bg-ink text-paper" : ""}`}>{t}</span>
        ))}
      </span>
      <div className="mt-2">
        {s.tab === "Records" && (
          <div className="demo-fade">
            <div className="grid grid-cols-3 gap-1.5">
              {[["Income", "₹1.4L"], ["Expense", s.added ? "₹1.1L" : "₹1.1L"], ["Net", "₹32K"]].map(([k, v], i) => (
                <div key={k} className={`rounded-lg border p-1.5 ${i === 2 ? "border-ink bg-ink text-paper" : "border-line bg-white"}`}>
                  <p className="text-[6px] font-bold uppercase opacity-70">{k}</p>
                  <p className="text-[11px] font-extrabold">{v}</p>
                </div>
              ))}
            </div>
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
          <div className="demo-fade grid grid-cols-[auto_1fr] items-center gap-4 rounded-[12px] border border-line bg-white p-3">
            <span className="relative size-[88px] rounded-full" style={{ background: "conic-gradient(#161616 0 45%, #6FA8FF 45% 72%, #64748B 72% 90%, #2f9d64 90% 100%)" }}>
              <span className="absolute inset-[16px] flex items-center justify-center rounded-full bg-white text-[9px] font-extrabold">₹1.1L</span>
            </span>
            <ul className="space-y-1 text-[8px] font-bold">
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
    { say: "Budget sets a monthly limit per category, and Repeat posts rent and salary by themselves.", at: "tab-Budget", tap: true },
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
    { say: "Tap Save return. Stock goes back up by itself.", at: "save", tap: true, then: (s) => ({ ...s, modal: false, saved: true, toast: "Return #R1 saved" }) },
  ],
});

/* ---------------- Payment modes ---------------- */

const paymentModes = demo({
  title: "Payment modes",
  theme: "admin",
  initial: { card: true, added: false, toast: null as string | null },
  screen: (s) => (
    <MiniShell role="accounts" active="Payment modes" title="Payment modes" sub="The choices in Paid by when recording a sale." toast={s.toast}>
      <MCard className="w-[300px]">
        <div className="flex gap-1.5 border-b border-line p-2">
          <div className="flex-1"><MField id="new" label="" value={s.added ? "" : "Cheque"} /></div>
          <MBtn id="add" className="self-end">+ Add</MBtn>
        </div>
        {[["Cash", true], ["UPI", true], ["Bank transfer", true], ["Card", s.card], ...(s.added ? [["Cheque", true]] : [])].map(([n, on]) => (
          <div key={n as string} className={`flex items-center justify-between px-3 py-1.5 ${n === "Cheque" ? "demo-in" : ""}`}>
            <span><span className="block text-[8.5px] font-bold">{n}</span><span className="text-[6.5px] text-slate">{on ? "On" : "Off"}</span></span>
            <MToggle on={on as boolean} id={n === "Card" ? "card" : undefined} />
          </div>
        ))}
      </MCard>
    </MiniShell>
  ),
  beats: [
    { say: "Type a new payment mode and tap Add.", at: "add", tap: true, then: (s) => ({ ...s, added: true, toast: "Cheque added" }) },
    { say: "Switch a mode off to hide it from new sales. Old sales still show it.", at: "card", tap: true, then: (s) => ({ ...s, card: false, toast: null }) },
  ],
});

/* ---------------- Customer side ---------------- */

export const customerDemo = demo({
  title: "Browse and enquire",
  theme: "customer",
  initial: { list: [] as string[], product: false, qty: null as number | null, side: false, wa: false, toast: null as string | null },
  screen: (s) => (
    <MiniCatalogue
      listCount={s.list.length}
      inList={s.list}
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
                <span className="rounded-full bg-paper py-1.5 text-center text-[8px] font-bold text-ink">WhatsApp</span>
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
              1. <b>Meridian Pulse S</b> (VK-4001)<br />&nbsp;&nbsp;₹3,500 · quantity not decided<br />&nbsp;&nbsp;vkwatches.in/catalogue?p=VK-4001<br />
              2. <b>Northline Field 42</b> (VK-2210)<br />&nbsp;&nbsp;₹6,100 × 2 = ₹12,200<br />&nbsp;&nbsp;vkwatches.in/catalogue?p=VK-2210<br />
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
            {[["Pulse S", IMG.smart, null], ["Field 42", IMG.field, 2]].map(([n, img, q]) => (
              <div key={n as string} className="mt-1.5 flex items-center gap-2 rounded-lg border border-line-dark bg-ink p-1.5">
                <MThumb src={img as string} size={30} />
                <span className="flex-1 text-[8.5px] font-bold">{n}</span>
                <MQty value={q as number | null} idPrefix={`l-${n}`} />
              </div>
            ))}
            <p className="mt-2 text-[7px] text-mist">Quantity is optional. Leave it empty if you&apos;re not sure.</p>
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
    { say: "This is the catalogue. Pick a category at the top, or search by name or code.", ms: 2800 },
    { say: "Tap + on any watch to add it to your list.", at: "add-w1", tap: true, then: (s) => ({ ...s, list: ["w1"], toast: "Pulse S added to your list" }) },
    { say: "Tap a watch to see its photos, details and price.", at: "card-w2", tap: true, then: (s) => ({ ...s, toast: null, product: true }) },
    { say: "Quantity is optional. Tap + if you know how many you want.", at: "q-plus", tap: true, then: (s) => ({ ...s, qty: 2 }) },
    { say: "Tap Add to my list.", at: "add-list", tap: true, then: (s) => ({ ...s, product: false, list: ["w1", "w2"], toast: "Field 42 added to your list" }) },
    { say: "Your list button shows how many you've picked. Tap it.", at: "list-btn", tap: true, then: (s) => ({ ...s, toast: null, side: true }) },
    { say: "Change quantities or remove watches, then tap Send list on WhatsApp.", at: "send", tap: true, then: (s) => ({ ...s, side: false, wa: true }) },
    { say: "WhatsApp opens with every watch, code, price, quantity and link typed for you. Just press send.", at: "wa-send", ms: 3600 },
  ],
});

/* ---------------- index ---------------- */

const BY_SLUG: Record<string, AnyDemo> = {
  customers,
  money,
  online,
  codes,
  team,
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

const HOME: Record<Role, AnyDemo> = { super: home("super"), staff: home("staff"), accounts: home("accounts") };

export function demoFor(slug: string, role: Role): AnyDemo | null {
  if (slug === "home") return HOME[role];
  return BY_SLUG[slug] ?? null;
}
