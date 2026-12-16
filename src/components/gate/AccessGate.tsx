"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, KeyRound, LockKeyhole, RotateCcw, X } from "lucide-react";
import {
  cancelAccessRequest,
  checkAccessCode,
  clearGateNotice,
  readGateNotice,
  subscribeSession,
  getCustomerSession,
  getRequestStatus,
  isValidMobile,
  normaliseCode,
  REQUEST_WAIT_MINUTES,
  sendAccessRequest,
  takeNext,
} from "@/lib/access";
import { fmtLeft } from "@/lib/admin/db";
import type { AccessRequest } from "@/lib/types";

type Step = "code" | "details" | "waiting" | "approved" | "rejected" | "expired";

const STEPS = [
  { key: "code", label: "Code" },
  { key: "details", label: "Details" },
  { key: "waiting", label: "Approval" },
] as const;

function stepIndex(step: Step) {
  if (step === "code") return 0;
  if (step === "details") return 1;
  return 2;
}

export function AccessGate() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("code");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const notice = useSyncExternalStore(subscribeSession, readGateNotice, () => null);

  const [approvedFor, setApprovedFor] = useState<string | null>(null);

  // Already approved in this browser tab: go straight to the catalogue (or the watch link they opened).
  useEffect(() => {
    if (getCustomerSession()) router.replace(takeNext());
  }, [router]);

  // Waiting: check the request until it is approved, rejected or expired.
  // Backend phase: replaced by a live WebSocket push from a Durable Object.
  useEffect(() => {
    if (step !== "waiting" || !request) return;
    let stop = false;
    const tick = async () => {
      const status = await getRequestStatus(request.id);
      if (stop) return;
      if (status === "approved") {
        const s = getCustomerSession();
        setApprovedFor(s ? fmtLeft(s.expiresAt - Date.now()) : null);
        setStep("approved");
        setTimeout(() => router.push(takeNext()), 1600);
      } else if (status === "rejected") setStep("rejected");
      else if (status === "expired") setStep("expired");
      else if (status === "cancelled") setStep("code");
    };
    const id = setInterval(tick, 1500);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [step, request, router]);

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
      setStep("details");
    } else if (res.reason === "locked") {
      setError(`Too many tries. Please wait ${res.retryInSeconds ?? 60} seconds.`);
    } else {
      setError("That code didn't work. Check it and try again.");
    }
  }

  async function submitDetails(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!isValidMobile(mobile)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    setBusy(true);
    setError(null);
    const req = await sendAccessRequest({ code: normaliseCode(code), name, mobile });
    setBusy(false);
    setRequest(req);
    setStep("waiting");
  }

  async function startAgain() {
    await cancelAccessRequest();
    setRequest(null);
    setCode("");
    setError(null);
    setStep("code");
  }

  return (
    <div className="w-full rounded-[var(--radius-card)] border border-line-dark bg-ink-2 p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] sm:p-9">
      <StepBar current={stepIndex(step)} done={step === "approved"} />

      <div className="mt-8" aria-live="polite">
        {step === "code" && (
          <form onSubmit={submitCode} className="animate-rise" noValidate>
            {notice && (
              <p className="mb-6 rounded-2xl border border-line-dark bg-ink px-4 py-3 text-sm font-semibold text-paper">
                {notice === "expired"
                  ? "Your 2-hour session has ended. Enter your code to continue."
                  : notice === "removed"
                    ? "VK Watches has ended your session. Enter your code to request access again."
                    : "You've logged out. Enter your code to come back in."}
              </p>
            )}
            <Heading icon={<KeyRound className="size-5" aria-hidden />} title="Enter access code">
              Use the code shared with you by VK Watches.
            </Heading>
            <label htmlFor="code" className="mt-7 block text-sm font-semibold text-mist">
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
              inputMode="text"
              placeholder="Type your code"
              autoFocus
              className={`mt-2 h-16 w-full rounded-[var(--radius-field)] border border-line-dark bg-ink px-5 text-center text-paper placeholder:font-sans placeholder:text-lg placeholder:tracking-normal placeholder:text-slate focus:border-sky focus:outline-none ${
                code ? "font-display text-xl tracking-[0.2em] sm:text-2xl" : "text-lg"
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
            <Heading icon={<LockKeyhole className="size-5" aria-hidden />} title="Your details">
              We send these to VK Watches for approval.
            </Heading>
            <label htmlFor="name" className="mt-7 block text-sm font-semibold text-mist">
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
              className="mt-2 w-full rounded-[var(--radius-field)] border border-line-dark bg-ink px-5 py-4 text-lg text-paper placeholder:text-slate focus:border-sky focus:outline-none"
            />
            <label htmlFor="mobile" className="mt-5 block text-sm font-semibold text-mist">
              Mobile number
            </label>
            <div className="mt-2 flex items-stretch overflow-hidden rounded-[var(--radius-field)] border border-line-dark bg-ink focus-within:border-sky">
              <span className="flex items-center border-r border-line-dark px-4 text-lg font-semibold text-mist">
                +91
              </span>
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
                className="w-full bg-transparent px-4 py-4 text-lg tracking-wide text-paper placeholder:text-slate focus:outline-none"
              />
            </div>
            <ErrorText message={error} />
            <PrimaryButton busy={busy}>
              Send request <ArrowRight className="size-5" aria-hidden />
            </PrimaryButton>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("code");
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-mist hover:text-paper"
            >
              <ArrowLeft className="size-4" aria-hidden /> Change code
            </button>
          </form>
        )}

        {step === "waiting" && request && (
          <Waiting request={request} onCancel={startAgain} />
        )}

        {step === "approved" && (
          <Result tone="ok" icon={<Check className="size-7" aria-hidden />} title="You're approved">
            {approvedFor ? `You can browse for ${approvedFor}. Opening the catalogue…` : "Opening the catalogue…"}
          </Result>
        )}

        {step === "rejected" && (
          <Result tone="bad" icon={<X className="size-7" aria-hidden />} title="Request not approved">
            Please contact VK Watches for help.
            <SecondaryButton onClick={startAgain}>
              <RotateCcw className="size-4" aria-hidden /> Start again
            </SecondaryButton>
          </Result>
        )}

        {step === "expired" && (
          <Result tone="bad" icon={<RotateCcw className="size-7" aria-hidden />} title="Request timed out">
            It wasn&apos;t approved in {REQUEST_WAIT_MINUTES} minutes. You can send it again.
            <SecondaryButton onClick={startAgain}>
              <RotateCcw className="size-4" aria-hidden /> Start again
            </SecondaryButton>
          </Result>
        )}
      </div>
    </div>
  );
}

function StepBar({ current, done }: { current: number; done: boolean }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
      {STEPS.map((s, i) => {
        const complete = i < current || done;
        const active = i === current && !done;
        return (
          <li key={s.key} className="flex flex-col gap-2">
            <span
              className={`h-1.5 rounded-full transition-colors duration-500 ${
                complete ? "bg-sky" : active ? "bg-paper" : "bg-ink-3"
              }`}
            />
            <span
              className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] ${
                active ? "text-paper" : complete ? "text-sky" : "text-slate"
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
  );
}

function Heading({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="flex size-11 items-center justify-center rounded-2xl bg-ink-3 text-sky">{icon}</span>
      <h2 className="mt-5 text-2xl font-bold tracking-tight text-paper sm:text-3xl">{title}</h2>
      <p className="mt-2 text-base text-mist">{children}</p>
    </div>
  );
}

function ErrorText({ message }: { message: string | null }) {
  return (
    <p role={message ? "alert" : undefined} className="mt-3 min-h-6 text-sm font-semibold text-danger">
      {message}
    </p>
  );
}

function PrimaryButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-paper px-6 py-4 text-base font-bold text-ink transition-colors hover:bg-white disabled:cursor-wait disabled:bg-mist"
    >
      {busy ? <Spinner /> : children}
    </button>
  );
}

function SecondaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-line-dark px-6 py-3.5 text-sm font-bold text-paper transition-colors hover:border-mist/50"
    >
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <span
      aria-label="Please wait"
      className="size-5 animate-spin rounded-full border-2 border-ink/25 border-t-ink"
    />
  );
}

function Waiting({ request, onCancel }: { request: AccessRequest; onCancel: () => void }) {
  const [now, setNow] = useState(() => request.createdAt);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((request.createdAt + REQUEST_WAIT_MINUTES * 60_000 - now) / 1000));
  const leftText = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const masked = `${request.mobile.slice(0, 2)}••••••${request.mobile.slice(-2)}`;
  return (
    <div className="animate-rise text-center">
      <Dial />
      <h2 className="mt-7 text-2xl font-bold tracking-tight text-paper sm:text-3xl">Waiting for approval</h2>
      <p className="mx-auto mt-2 max-w-sm text-base text-mist">
        VK Watches will approve your request shortly. Keep this page open.
      </p>
      <dl className="mt-7 divide-y divide-line-dark rounded-2xl bg-ink px-5 text-left text-sm">
        {[
          ["Name", request.name],
          ["Mobile", `+91 ${masked}`],
          ["Request cancels in", leftText],
        ].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-3">
            <dt className="text-slate">{k}</dt>
            <dd className="min-w-0 truncate font-semibold text-paper">{v}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={onCancel}
        className="mt-5 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-mist hover:text-paper"
      >
        <X className="size-4" aria-hidden /> Cancel request
      </button>
    </div>
  );
}

/** Watch dial with a sweeping second hand. */
function Dial() {
  return (
    <div className="relative mx-auto size-32" aria-hidden>
      <span className="animate-pulse-ring absolute inset-0 rounded-full border border-sky/50" />
      <svg viewBox="0 0 120 120" className="relative size-full">
        <circle cx="60" cy="60" r="56" fill="#161616" stroke="#2e3034" strokeWidth="2" />
        {Array.from({ length: 12 }).map((_, i) => (
          <line
            key={i}
            x1="60"
            y1={i % 3 === 0 ? 10 : 12}
            x2="60"
            y2={i % 3 === 0 ? 20 : 17}
            stroke={i % 3 === 0 ? "#f5f5f5" : "#64748b"}
            strokeWidth={i % 3 === 0 ? 3 : 2}
            strokeLinecap="round"
            transform={`rotate(${i * 30} 60 60)`}
          />
        ))}
        <line x1="60" y1="60" x2="60" y2="34" stroke="#b9bdc7" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-50 60 60)" />
        <g className="animate-sweep">
          <line x1="60" y1="70" x2="60" y2="22" stroke="#6fa8ff" strokeWidth="2" strokeLinecap="round" />
        </g>
        <circle cx="60" cy="60" r="4" fill="#6fa8ff" />
      </svg>
    </div>
  );
}

function Result({
  tone,
  icon,
  title,
  children,
}: {
  tone: "ok" | "bad";
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="animate-rise py-4 text-center">
      <span
        className={`mx-auto flex size-16 items-center justify-center rounded-full ${
          tone === "ok" ? "bg-sky text-ink" : "bg-ink-3 text-danger"
        }`}
      >
        {icon}
      </span>
      <h2 className="mt-6 text-2xl font-bold tracking-tight text-paper sm:text-3xl">{title}</h2>
      <div className="mx-auto mt-2 max-w-sm text-base text-mist">{children}</div>
    </div>
  );
}
