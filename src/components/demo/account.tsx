/* eslint-disable @next/next/no-img-element -- tiny static tutorial images */
/**
 * Forgot password walkthrough: a small copy of the sign-in page (src/components/admin/AdminLogin.tsx)
 * with the same labels, plus the email the person gets. Kept apart from scripts.tsx so the sign-in
 * page can show this video without loading every other walkthrough.
 */
import { ArrowRight, KeyRound, LockKeyhole, Mail, MailCheck } from "lucide-react";
import { demo, SCREEN_H, SCREEN_W } from "./DemoPlayer";

type View = "signin" | "forgot" | "sent" | "email" | "set" | "saved";
interface S {
  screen: View;
  email: boolean;
  pw: boolean;
}

const EMAIL = "ravi@gmail.com";

function Input({ id, label, value, placeholder, focus }: { id?: string; label: string; value?: string; placeholder: string; focus?: boolean }) {
  return (
    <div className="mt-2">
      <p className="text-[7px] font-semibold text-mist">{label}</p>
      <div
        data-demo={id}
        className={`mt-1 flex h-[22px] items-center rounded-lg border bg-ink px-2 text-[8px] ${focus ? "border-sky" : "border-line-dark"} ${value ? "text-paper" : "text-slate"}`}
      >
        {value || placeholder}
        {focus && <span className="ml-px inline-block h-2.5 w-px animate-pulse bg-paper" />}
      </div>
    </div>
  );
}

function Primary({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <span data-demo={id} className="mt-2.5 flex h-[22px] items-center justify-center gap-1 rounded-full bg-paper text-[8px] font-bold text-ink">
      {children}
    </span>
  );
}

function Secondary({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <span data-demo={id} className="mt-1.5 flex h-[22px] items-center justify-center rounded-full border border-line-dark text-[8px] font-bold text-paper">
      {children}
    </span>
  );
}

function Head({ icon: Icon, title, sub }: { icon: typeof Mail; title: string; sub?: string }) {
  return (
    <>
      <span className="flex size-6 items-center justify-center rounded-lg bg-ink-3 text-sky">
        <Icon className="size-3" />
      </span>
      <p className="mt-1.5 text-[12px] font-bold tracking-tight">{title}</p>
      {sub && <p className="mt-0.5 text-[7px] leading-snug text-mist">{sub}</p>}
    </>
  );
}

function SignIn({ saved }: { saved: boolean }) {
  return (
    <>
      <Head icon={LockKeyhole} title="Sign in" sub="For VK Watches Super Admin, staff and accounts." />
      {saved && (
        <p data-demo="saved-note" className="demo-pop mt-1.5 rounded-lg border border-line-dark bg-ink-3 px-2 py-1 text-[7px] font-semibold text-ok">
          Password saved. Sign in with your new password.
        </p>
      )}
      <Input label="Email or login ID" value={saved ? EMAIL : ""} placeholder="you@example.com or login ID" />
      <Input label="Password" placeholder="Password" focus={saved} />
      <Primary id="signin-btn">
        Sign in <ArrowRight className="size-2.5" />
      </Primary>
      <p data-demo="forgot-link" className="mx-auto mt-1.5 w-max rounded-full px-2 py-0.5 text-[7.5px] font-semibold text-sky">
        Forgot password?
      </p>
    </>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="demo-fade w-[240px] rounded-[14px] border border-line-dark bg-ink-2 p-3.5">{children}</div>;
}

/** The email as it arrives: plain text, one link. */
function EmailView() {
  return (
    <div className="demo-pop w-[330px] overflow-hidden rounded-[12px] bg-white text-ink shadow-2xl">
      <div className="border-b border-line px-3 py-2">
        <p className="text-[9.5px] font-extrabold">VK Watches: set a new password</p>
        <p className="mt-0.5 text-[6.5px] font-semibold text-slate">From VK Watches &lt;no-reply@vkwatches.in&gt; Ã‚Â· to {EMAIL}</p>
      </div>
      <div className="flex flex-col gap-1.5 px-3 py-2.5 text-[7.5px] leading-snug">
        <p>Hello Ravi,</p>
        <p>Someone asked to set a new password for your VK Watches login {EMAIL}.</p>
        <p>Open this link to choose a new password:</p>
        <p data-demo="mail-link" className="w-max font-semibold text-[#2b5fb3] underline">https://vkwatches.in/vk-admin#set=Ã¢â‚¬Â¦</p>
        <p>The link works once. It stops working after 60 minutes.</p>
        <p className="text-slate">If you didn&apos;t ask for this, ignore this email. Your password stays as it is.</p>
        <p className="font-semibold">VK Watches</p>
      </div>
    </div>
  );
}

function ForgotScreen({ s }: { s: S }) {
  let card: React.ReactNode;
  switch (s.screen) {
    case "forgot":
      card = (
        <Card>
          <Head icon={Mail} title="Forgot password" sub="Enter the email you sign in with. We'll email you a link to set a new password." />
          <Input id="forgot-email" label="Email you sign in with" value={s.email ? EMAIL : ""} placeholder="you@example.com" focus={!s.email} />
          <Primary id="send-link">
            Send link <ArrowRight className="size-2.5" />
          </Primary>
          <Secondary>Back to sign in</Secondary>
        </Card>
      );
      break;
    case "sent":
    case "email":
      card = (
        <Card>
          <Head icon={MailCheck} title="Check your email" />
          <p data-demo="sent-text" className="mt-1 text-[7px] leading-snug text-mist">
            If <span className="font-semibold text-paper">{EMAIL}</span> belongs to a VK Watches login, we&apos;ve sent it a link to set a new password.
            The link works once, for 60 minutes. Check the spam folder too.
          </p>
          <Secondary>Back to sign in</Secondary>
        </Card>
      );
      break;
    case "set":
      card = (
        <Card>
          <Head icon={KeyRound} title="Set a new password" />
          <p className="mt-0.5 text-[7px] text-mist">
            Login: <span className="font-semibold text-paper">{EMAIL}</span>
          </p>
          <Input id="set-pw" label="New password" value={s.pw ? "Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢" : ""} placeholder="New password" focus={!s.pw} />
          <p className="mt-0.5 text-[6.5px] text-slate">At least 12 characters.</p>
          <Input label="New password again" value={s.pw ? "Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢" : ""} placeholder="New password again" />
          <Primary id="save-pw">Save password</Primary>
        </Card>
      );
      break;
    default:
      card = (
        <Card>
          <SignIn saved={s.screen === "saved"} />
        </Card>
      );
  }
  return (
    <div className="relative flex flex-col bg-ink text-paper" style={{ width: SCREEN_W, height: SCREEN_H }}>
      <div className="flex items-center justify-between px-5 pt-3">
        <img src="/brand/wordmark-white.png" alt="" className="w-[84px]" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-2 py-0.5 text-[6px] font-bold uppercase tracking-[0.16em] text-mist">Admin</span>
      </div>
      <div className="flex flex-1 items-center justify-center">{card}</div>
      {s.screen === "email" && (
        <div className="demo-fade absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-5">
          <EmailView />
        </div>
      )}
    </div>
  );
}

export const forgotDemo = demo<S>({
  title: "Forgot password",
  theme: "customer",
  initial: { screen: "signin", email: false, pw: false },
  screen: (s) => <ForgotScreen s={s} />,
  beats: [
    { say: "Forgot your password? On the sign-in page, tap Forgot password? under the Sign in button.", at: "forgot-link", tap: true, then: (s) => ({ ...s, screen: "forgot" }) },
    { say: "Type the email you sign in with.", at: "forgot-email", then: (s) => ({ ...s, email: true }) },
    { say: "Tap Send link.", at: "send-link", tap: true, then: (s) => ({ ...s, screen: "sent" }) },
    { say: "If that email belongs to a VK Watches login, a link is on its way. Check the spam folder too.", at: "sent-text", ms: 3000 },
    { say: "Open the email VK Watches: set a new password. The link works once, for 60 minutes.", ms: 3200, then: (s) => ({ ...s, screen: "email" }) },
    { say: "Tap the link. It opens the VK Watches sign-in page on a Set a new password screen.", at: "mail-link", tap: true, then: (s) => ({ ...s, screen: "set" }) },
    { say: "Type a new password twice. Use at least 12 characters that are hard to guess.", at: "set-pw", then: (s) => ({ ...s, pw: true }) },
    { say: "Tap Save password. Any phone or computer still signed in with the old password is logged out.", at: "save-pw", tap: true, then: (s) => ({ ...s, screen: "saved" }) },
    { say: "Sign in with the new password. You also get an email saying your password was changed.", at: "signin-btn", ms: 3000 },
    { say: "You sign in with a login ID, not an email? Then we can't email you: ask the Super Admin to set a new password in Team logins.", ms: 3400 },
  ],
});
