"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleHelp, Eye, EyeOff, KeyRound, LinkOff, LockKeyhole, Mail, MailCheck } from "lucide-react";
import {
  checkLink,
  markSignedOut,
  requestReset,
  setPasswordFromLink,
  signIn,
  useAdminSession,
  type LinkInfo,
} from "@/lib/admin/auth";
import { clearLinkToken, useLinkToken } from "@/lib/admin/link";
import { PASSWORD_MIN } from "@/lib/admin/model";
import { Wordmark } from "@/components/brand/Logo";
// Only the Forgot password video: scripts.tsx holds every other walkthrough and stays out of this page.
import { forgotDemo } from "@/components/demo/account";
import { DemoPlayer } from "@/components/demo/DemoPlayer";
import { HELP } from "./help";
import { ADMIN_BASE } from "./nav";

/**
 * /vk-admin: sign in, Forgot password, Check your email, and the screen an email link opens
 * (/vk-admin#set=<token>: Set a new password, or "This link doesn't work any more").
 * The Forgot password screen has a "How it works" video with the steps from help.ts.
 */

type Mode = "signin" | "forgot" | "sent";

const NOT_EMAIL = "You sign in with a login ID, so we can't email you. Ask the Super Admin to set a new password for you in Team logins.";
const SAVED = "Password saved. Sign in with your new password.";

const INPUT =
  "mt-2 h-12 w-full rounded-2xl border border-line-dark bg-ink px-4 text-base text-paper placeholder:text-slate focus:border-sky focus:outline-none sm:h-14 sm:px-5 sm:text-lg";
const LABEL = "mt-4 block text-sm font-semibold text-mist";
const PRIMARY =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-paper text-base font-bold text-ink hover:bg-white disabled:cursor-wait disabled:bg-mist sm:h-14";
const SECONDARY =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-line-dark text-base font-bold text-paper hover:bg-ink-3 sm:h-14";
const TEXT_BTN = "mx-auto mt-4 block rounded-full px-3 py-1.5 text-sm font-semibold text-sky hover:bg-ink-3";

export function AdminLogin() {
  const router = useRouter();
  const session = useAdminSession();
  const linkToken = useLinkToken();
  const [mode, setMode] = useState<Mode>("signin");
  const [id, setId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState("");

  // Signed in already: go to Home, unless an email link is open on this page, or the "Password saved"
  // note is showing (another admin may be signed in on this browser; signing in clears the note).
  useEffect(() => {
    if (session && !linkToken && !note) router.replace(`${ADMIN_BASE}/home`);
  }, [session, linkToken, note, router]);

  const toSignIn = () => {
    clearLinkToken();
    setNote(null);
    setMode("signin");
  };
  const toForgot = () => {
    clearLinkToken();
    setNote(null);
    setMode("forgot");
  };

  let screen: React.ReactNode;
  if (linkToken) {
    screen = (
      <LinkScreen
        key={linkToken}
        token={linkToken}
        onBack={toSignIn}
        onForgot={toForgot}
        onSaved={(login) => {
          clearLinkToken();
          // The server ended every admin session of this login.
          if (session && session.login === login) markSignedOut();
          setId(login);
          setNote(SAVED);
          setMode("signin");
        }}
      />
    );
  } else if (mode === "forgot") {
    screen = (
      <ForgotForm
        initial={id.includes("@") ? id.trim().toLowerCase() : ""}
        onBack={toSignIn}
        onSent={(email) => {
          setSentTo(email);
          setMode("sent");
        }}
      />
    );
  } else if (mode === "sent") {
    screen = <Sent email={sentTo} onBack={toSignIn} />;
  } else {
    screen = <SignInForm id={id} setId={setId} note={note} onForgot={toForgot} onSignedIn={() => setNote(null)} />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-ink text-paper">
      <header className="shell flex items-center justify-between pt-5 sm:pt-8">
        <Wordmark className="w-36 sm:w-48" />
        <span className="rounded-full border border-line-dark bg-ink-2 px-3 py-1.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-mist">Admin</span>
      </header>

      <main className="shell flex flex-1 items-center justify-center py-6 sm:py-10">
        <div className="w-full max-w-[30rem] rounded-[1.5rem] border border-line-dark bg-ink-2 p-5 sm:rounded-[1.75rem] sm:p-9">{screen}</div>
      </main>
    </div>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return <span className="flex size-10 items-center justify-center rounded-2xl bg-ink-3 text-sky sm:size-11">{children}</span>;
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="mt-4 break-words text-xl font-bold tracking-tight sm:text-3xl">{children}</h1>;
}

function Spinner({ label }: { label: string }) {
  return <span aria-label={label} className="size-5 animate-spin rounded-full border-2 border-ink/25 border-t-ink" />;
}

function ErrorLine({ error }: { error: string | null }) {
  return <p role={error ? "alert" : undefined} className="mt-2.5 min-h-5 text-sm font-semibold text-danger">{error}</p>;
}

/** Password box with a show/hide button (the same look as on the sign-in form). */
function PasswordBox(props: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  show: boolean;
  onToggle?: () => void;
  placeholder: string;
  autoFocus?: boolean;
  describedBy?: string;
}) {
  return (
    <div className="mt-2 flex h-12 items-center rounded-2xl border border-line-dark bg-ink focus-within:border-sky sm:h-14">
      <input
        id={props.id}
        type={props.show ? "text" : "password"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoComplete={props.autoComplete}
        autoFocus={props.autoFocus}
        aria-describedby={props.describedBy}
        className="h-full w-full min-w-0 bg-transparent px-4 text-base text-paper placeholder:text-slate focus:outline-none sm:px-5 sm:text-lg"
        placeholder={props.placeholder}
      />
      {props.onToggle && (
        <button
          type="button"
          onClick={props.onToggle}
          aria-label={props.show ? "Hide password" : "Show password"}
          className="mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-mist hover:bg-ink-3 hover:text-paper"
        >
          {props.show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      )}
    </div>
  );
}

function SignInForm({
  id,
  setId,
  note,
  onForgot,
  onSignedIn,
}: {
  id: string;
  setId: (v: string) => void;
  note: string | null;
  onForgot: () => void;
  onSignedIn: () => void;
}) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!id.trim() || !pw) return setError("Enter your login ID and password.");
    setBusy(true);
    setError(null);
    const r = await signIn(id, pw);
    setBusy(false);
    if (!r.ok) setError(r.error);
    else onSignedIn();
  }

  return (
    <form onSubmit={submit} noValidate className="animate-rise">
      <Icon>
        <LockKeyhole className="size-5" aria-hidden />
      </Icon>
      <Title>Sign in</Title>
      <p className="mt-1.5 text-sm text-mist sm:text-base">For VK Watches Super Admin, staff and accounts.</p>
      {note && (
        <p role="status" className="mt-4 rounded-2xl border border-line-dark bg-ink-3 px-4 py-3 text-sm font-semibold text-ok">
          {note}
        </p>
      )}

      <label htmlFor="admin-id" className="mt-5 block text-sm font-semibold text-mist">Email or login ID</label>
      <input
        id="admin-id"
        value={id}
        onChange={(e) => { setId(e.target.value); setError(null); }}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus={!id}
        className={INPUT}
        placeholder="you@example.com or login ID"
      />
      <label htmlFor="admin-pw" className={LABEL}>Password</label>
      <PasswordBox
        id="admin-pw"
        value={pw}
        onChange={(v) => { setPw(v); setError(null); }}
        autoComplete="current-password"
        autoFocus={!!id}
        show={show}
        onToggle={() => setShow(!show)}
        placeholder="Password"
      />
      <ErrorLine error={error} />
      <button type="submit" disabled={busy} className={`${PRIMARY} mt-1`}>
        {busy ? (
          <Spinner label="Signing in" />
        ) : (
          <>
            Sign in <ArrowRight className="size-5" aria-hidden />
          </>
        )}
      </button>
      <button type="button" onClick={onForgot} className={TEXT_BTN}>
        Forgot password?
      </button>
    </form>
  );
}

function ForgotForm({ initial, onSent, onBack }: { initial: string; onSent: (email: string) => void; onBack: () => void }) {
  const [email, setEmail] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = email.trim().toLowerCase();
    if (!value) return setError("Enter the email you sign in with.");
    if (!value.includes("@")) return setError(NOT_EMAIL);
    setBusy(true);
    setError(null);
    const r = await requestReset(value);
    setBusy(false);
    if (r.ok) onSent(value);
    else setError(r.error);
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="animate-rise">
        <Icon>
          <Mail className="size-5" aria-hidden />
        </Icon>
        <Title>Forgot password</Title>
        <p className="mt-1.5 text-sm text-mist sm:text-base">
          Enter the email you sign in with. We&apos;ll email you a link to set a new password.
        </p>
        <label htmlFor="forgot-email" className="mt-5 block text-sm font-semibold text-mist">Email you sign in with</label>
        <input
          id="forgot-email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setError(null); }}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          className={INPUT}
          placeholder="you@example.com"
        />
        <ErrorLine error={error} />
        <button type="submit" disabled={busy} className={`${PRIMARY} mt-1`}>
          {busy ? (
            <Spinner label="Sending" />
          ) : (
            <>
              Send link <ArrowRight className="size-5" aria-hidden />
            </>
          )}
        </button>
        <button type="button" onClick={onBack} className={`${SECONDARY} mt-3`}>
          Back to sign in
        </button>
        <button
          type="button"
          aria-expanded={help}
          aria-controls="forgot-help"
          onClick={() => setHelp(!help)}
          className="mx-auto mt-4 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-sky hover:bg-ink-3"
        >
          <CircleHelp className="size-4" aria-hidden /> How it works
        </button>
      </form>
      {help && <ForgotHelp />}
    </>
  );
}

/** Video and steps for Forgot password (same as on the Help page). */
function ForgotHelp() {
  const h = HELP.forgot;
  return (
    <section id="forgot-help" aria-label="How Forgot password works" className="animate-rise mt-5 border-t border-line-dark pt-5">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky">How it works</p>
      <h2 className="mt-1 text-lg font-extrabold">{h.title}</h2>
      <p className="mt-1 text-sm text-mist">{h.summary}</p>
      <DemoPlayer demo={forgotDemo} autoplay={false} className="mt-4" />
      <ol className="mt-4 flex flex-col gap-2">
        {h.steps.map((s, i) => (
          <li key={s} className="flex gap-3 rounded-2xl bg-ink p-3 text-sm text-paper">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink-3 text-xs font-extrabold text-sky">{i + 1}</span>
            <span className="min-w-0">{s}</span>
          </li>
        ))}
      </ol>
      {h.tips && (
        <ul className="mt-3 flex flex-col gap-1.5 text-sm text-mist">
          {h.tips.map((tip) => (
            <li key={tip} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-sky" aria-hidden />
              <span className="min-w-0">{tip}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Sent({ email, onBack }: { email: string; onBack: () => void }) {
  return (
    <div className="animate-rise">
      <Icon>
        <MailCheck className="size-5" aria-hidden />
      </Icon>
      <Title>Check your email</Title>
      <p className="mt-3 break-words text-sm text-mist sm:text-base">
        If <span className="font-semibold text-paper">{email}</span> belongs to a VK Watches login, we&apos;ve sent it a link to set a new
        password. The link works once, for 60 minutes. Check the spam folder too.
      </p>
      <button type="button" onClick={onBack} className={`${SECONDARY} mt-6`}>
        Back to sign in
      </button>
    </div>
  );
}

type Checked = { ok: true; link: LinkInfo } | { ok: false; error: string; invalid: boolean };

/** What an email link opens. Checking the link does not use it up; only saving does. */
function LinkScreen({ token, onSaved, onForgot, onBack }: { token: string; onSaved: (login: string) => void; onForgot: () => void; onBack: () => void }) {
  const [tries, setTries] = useState(0);
  const [result, setResult] = useState<{ tries: number; r: Checked } | null>(null);

  useEffect(() => {
    let live = true;
    checkLink(token).then((r) => {
      if (!live) return;
      setResult({ tries, r: r.ok ? r : { ok: false, error: r.error, invalid: r.reason === "invalid" } });
    });
    return () => {
      live = false;
    };
  }, [token, tries]);

  const r = result && result.tries === tries ? result.r : null;
  if (!r) {
    return (
      <div className="animate-rise">
        <Icon>
          <KeyRound className="size-5" aria-hidden />
        </Icon>
        <Title>Set a new password</Title>
        <p className="mt-3 flex items-center gap-3 text-sm text-mist sm:text-base">
          <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-mist/25 border-t-mist" />
          Checking your link…
        </p>
      </div>
    );
  }
  if (!r.ok && r.invalid) return <BadLink onForgot={onForgot} onBack={onBack} />;
  if (!r.ok) {
    return (
      <div className="animate-rise">
        <Icon>
          <KeyRound className="size-5" aria-hidden />
        </Icon>
        <Title>Set a new password</Title>
        <ErrorLine error={r.error} />
        <button type="button" onClick={() => setTries(tries + 1)} className={`${PRIMARY} mt-1`}>
          Try again
        </button>
        <button type="button" onClick={onBack} className={`${SECONDARY} mt-3`}>
          Back to sign in
        </button>
      </div>
    );
  }
  return (
    <SetForm
      token={token}
      link={r.link}
      onSaved={onSaved}
      onBad={() => setResult({ tries, r: { ok: false, error: "", invalid: true } })}
      onBack={onBack}
    />
  );
}

function SetForm({ token, link, onSaved, onBad, onBack }: { token: string; link: LinkInfo; onSaved: (login: string) => void; onBad: () => void; onBack: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (pw.length < PASSWORD_MIN) return setError(`New password needs at least ${PASSWORD_MIN} characters.`);
    if (pw !== pw2) return setError("The two new passwords don't match.");
    setBusy(true);
    setError(null);
    const r = await setPasswordFromLink(token, pw);
    setBusy(false);
    if (r.ok) onSaved(r.login || link.login);
    else if (r.reason === "invalid") onBad();
    else setError(r.error);
  }

  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
  };

  return (
    <form onSubmit={submit} noValidate className="animate-rise">
      <Icon>
        <KeyRound className="size-5" aria-hidden />
      </Icon>
      <Title>{link.firstTime ? `Welcome, ${link.name}` : "Set a new password"}</Title>
      <p className="mt-1.5 break-words text-sm text-mist sm:text-base">
        Login: <span className="font-semibold text-paper">{link.login}</span>
      </p>
      <p className="mt-1.5 text-sm text-mist sm:text-base">
        {link.firstTime
          ? "Choose a password to finish setting up your login."
          : "Choose a new password. Devices still signed in with your old password will be logged out."}
      </p>
      {/* Lets password managers save the new password under the right login. */}
      <input type="text" name="username" autoComplete="username" value={link.login} readOnly hidden />

      <label htmlFor="set-pw" className="mt-5 block text-sm font-semibold text-mist">New password</label>
      <PasswordBox
        id="set-pw"
        value={pw}
        onChange={edit(setPw)}
        autoComplete="new-password"
        show={show}
        onToggle={() => setShow(!show)}
        placeholder="New password"
        autoFocus
        describedBy="set-pw-hint"
      />
      <p id="set-pw-hint" className="mt-1.5 text-sm text-slate">At least {PASSWORD_MIN} characters.</p>
      <label htmlFor="set-pw2" className={LABEL}>New password again</label>
      <PasswordBox id="set-pw2" value={pw2} onChange={edit(setPw2)} autoComplete="new-password" show={show} placeholder="New password again" />
      <ErrorLine error={error} />
      <button type="submit" disabled={busy} className={`${PRIMARY} mt-1`}>
        {busy ? <Spinner label="Saving" /> : "Save password"}
      </button>
      <button type="button" onClick={onBack} className={`${SECONDARY} mt-3`}>
        Back to sign in
      </button>
    </form>
  );
}

function BadLink({ onForgot, onBack }: { onForgot: () => void; onBack: () => void }) {
  return (
    <div className="animate-rise">
      <Icon>
        <LinkOff className="size-5" aria-hidden />
      </Icon>
      <Title>This link doesn&apos;t work any more</Title>
      <p className="mt-3 text-sm text-mist sm:text-base">It has expired or was already used. Ask for a new link, or ask the Super Admin.</p>
      <button type="button" onClick={onForgot} className={`${PRIMARY} mt-6`}>
        Ask for a new link
      </button>
      <button type="button" onClick={onBack} className={`${SECONDARY} mt-3`}>
        Back to sign in
      </button>
    </div>
  );
}
