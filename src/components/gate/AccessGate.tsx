"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, KeyRound, UserRound } from "lucide-react";
import {
  checkAccessCode,
  clearGateNotice,
  enterCatalogue,
  isValidMobile,
  normaliseCode,
  readGateNotice,
  rememberDetails,
  rememberedDetails,
  serverSessionSnapshot,
  sessionSnapshot,
  subscribeSession,
  takeNext,
} from "@/lib/access";

type Step = "code" | "details" | "in";

const STEPS = [
  { key: "code", label: "Code" },
  { key: "details", label: "Your details" },
] as const;

export function AccessGate() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("code");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const notice = useSyncExternalStore(subscribeSession, readGateNotice, () => null);
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const checked = useRef(false);

  // Already inside in this browser: go straight to the catalogue (or the watch link they opened).
  // Only for the first answer from the server, so a fresh entry still shows the welcome step.
  useEffect(() => {
    if (session === undefined || checked.current) return;
    checked.current = true;
    if (session) router.replace(takeNext());
  }, [session, router]);

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    const c = normaliseCode(code);
    if (c.length < 4) {
      setError("Enter the access code you were given.");
      return;
    }
    setBusy(true);
    setError(null);
    if (notice) clearGateNotice();
    const res = await checkAccessCode(c);
    setBusy(false);
    if (res.ok) {
      // Same device as last time: fill in the name and number they used (they can still change them).
      const saved = rememberedDetails();
      if (saved) {
        if (!name) setName(saved.name);
        if (!mobile) setMobile(saved.mobile);
      }
      setStep("details");
    } else if (res.reason === "locked") setError(`Too many tries. Please wait ${res.retryInSeconds ?? 60} seconds.`);
    else setError("That code didn't work. Check it and try again.");
  }

  async function submitDetails(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Enter your full name.");
    if (!isValidMobile(mobile)) return setError("Enter a valid 10-digit mobile number.");
    setBusy(true);
    setError(null);
    const res = await enterCatalogue({ code: normaliseCode(code), name, mobile });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      if (res.error.includes("code")) setStep("code");
      return;
    }
    rememberDetails(name, mobile);
    setName(res.name);
    setStep("in");
    setTimeout(() => router.push(takeNext()), 900);
  }

  const current = step === "code" ? 0 : 1;

  return (
    <div className="w-full rounded-[var(--radius-card)] border border-line-dark bg-ink-2 p-5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] sm:p-9">
      <ol className="grid grid-cols-2 gap-2" aria-label="Steps">
        {STEPS.map((s, i) => {
          const complete = i < current || step === "in";
          const active = i === current && step !== "in";
          return (
            <li key={s.key} className="flex flex-col gap-1.5 sm:gap-2">
              <span className={`h-1.5 rounded-full transition-colors duration-500 ${complete ? "bg-royal" : active ? "bg-paper" : "bg-ink-3"}`} />
              <span
                className={`flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] sm:text-xs ${
                  active ? "text-paper" : complete ? "text-royal-text" : "text-slate"
                }`}
                aria-current={active ? "step" : undefined}
              >
                {complete ? <Check className="size-3.5" aria-hidden /> : <span>{i + 1}</span>}
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 sm:mt-8" aria-live="polite">
        {step === "code" && (
          <form onSubmit={submitCode} className="animate-rise" noValidate>
            {notice && (
              <p className="mb-5 rounded-2xl border border-line-dark bg-ink px-4 py-3 text-sm font-semibold text-paper">
                {notice === "expired"
                  ? "Your 2-hour session has ended. Enter your code to continue."
                  : notice === "removed"
                    ? "VK Watches has ended your session. Enter your code to come back in."
                    : "You've logged out. Enter your code to come back in."}
              </p>
            )}
            <Heading icon={<KeyRound className="size-5" aria-hidden />} title="Enter access code">
              Use the code shared with you by VK Watches.
            </Heading>
            <label htmlFor="code" className="mt-5 block text-sm font-semibold text-mist sm:mt-7">
              Access code
            </label>
            <input
              id="code"
              name="code"
              value={code}
              onChange={(e) => {
                setCode(normaliseCode(e.target.value));
                setError(null);
              }}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Type your code"
              autoFocus
              className={`mt-2 h-14 w-full rounded-[var(--radius-field)] border border-line-dark bg-ink px-5 text-center text-paper placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-slate focus:border-royal focus:outline-none sm:h-16 ${
                code ? "font-display text-lg tracking-[0.2em] sm:text-2xl" : "text-base"
              }`}
            />
            <ErrorText message={error} />
            <PrimaryButton busy={busy}>
              Continue <ArrowRight className="size-5" aria-hidden />
            </PrimaryButton>
          </form>
        )}

        {step === "details" && (
          <form onSubmit={submitDetails} className="animate-rise" noValidate>
            <Heading icon={<UserRound className="size-5" aria-hidden />} title="Your details">
              Your name and number, so VK Watches knows who is browsing.
            </Heading>
            <label htmlFor="name" className="mt-5 block text-sm font-semibold text-mist sm:mt-7">
              Full name
            </label>
            <input
              id="name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value.slice(0, 60));
                setError(null);
              }}
              autoComplete="name"
              autoFocus
              placeholder="Your name"
              className="mt-2 h-12 w-full rounded-[var(--radius-field)] border border-line-dark bg-ink px-4 text-base text-paper placeholder:text-slate focus:border-royal focus:outline-none sm:h-14 sm:px-5 sm:text-lg"
            />
            <label htmlFor="mobile" className="mt-4 block text-sm font-semibold text-mist sm:mt-5">
              Mobile number
            </label>
            <div className="mt-2 flex h-12 items-stretch overflow-hidden rounded-[var(--radius-field)] border border-line-dark bg-ink focus-within:border-royal sm:h-14">
              <span className="flex items-center border-r border-line-dark px-4 text-base font-semibold text-mist sm:text-lg">+91</span>
              <input
                id="mobile"
                name="mobile"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/\D/g, "").slice(0, 10));
                  setError(null);
                }}
                autoComplete="tel-national"
                inputMode="numeric"
                placeholder="10-digit number"
                className="w-full bg-transparent px-4 text-base tracking-wide text-paper placeholder:text-slate focus:outline-none sm:text-lg"
              />
            </div>
            <ErrorText message={error} />
            <PrimaryButton busy={busy}>
              Enter catalogue <ArrowRight className="size-5" aria-hidden />
            </PrimaryButton>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("code");
              }}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-mist hover:text-paper"
            >
              <ArrowLeft className="size-4" aria-hidden /> Change code
            </button>
          </form>
        )}

        {step === "in" && (
          <div className="animate-rise py-3 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-royal text-white">
              <Check className="size-7" aria-hidden />
            </span>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-paper sm:text-2xl">Welcome, {name.split(" ")[0]}</h2>
            <p className="mx-auto mt-1.5 max-w-xs text-sm text-mist">You can browse for 2 hours. Opening the catalogue…</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Heading({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="flex size-10 items-center justify-center rounded-2xl bg-ink-3 text-royal-text sm:size-11">{icon}</span>
      <h2 className="mt-4 text-xl font-bold tracking-tight text-paper sm:mt-5 sm:text-3xl">{title}</h2>
      <p className="mt-1.5 text-sm text-mist sm:mt-2 sm:text-base">{children}</p>
    </div>
  );
}

function ErrorText({ message }: { message: string | null }) {
  return (
    <p role={message ? "alert" : undefined} className="mt-2.5 min-h-5 text-sm font-semibold text-danger">
      {message}
    </p>
  );
}

function PrimaryButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition-colors bg-royal text-white shadow-[0_16px_40px_-16px_rgba(36,86,224,0.95)] hover:bg-royal-deep disabled:cursor-wait disabled:bg-slate sm:h-14"
    >
      {busy ? <span aria-label="Please wait" className="size-5 animate-spin rounded-full border-2 border-ink/25 border-t-ink" /> : children}
    </button>
  );
}
