"use client";

import { useState } from "react";
import { changePassword } from "@/lib/admin/auth";
import { PASSWORD_MIN } from "@/lib/admin/model";
import { Button, Field, Input, Modal, Toggle, toast } from "./ui";

/** Change your own password (every role). Opened from the panel menu. */
export function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Change password">
      {open && <PasswordFields onDone={onClose} onCancel={onClose} />}
    </Modal>
  );
}

function PasswordFields({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [logoutOthers, setLogoutOthers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!current) return setError("Enter your current password.");
    if (next.length < PASSWORD_MIN) return setError(`New password needs at least ${PASSWORD_MIN} characters.`);
    if (next !== again) return setError("The two new passwords don't match.");
    setBusy(true);
    setError(null);
    const r = await changePassword({ current, next, logoutOthers });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast("Password changed");
    onDone();
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Field label="Current password">
        <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" autoFocus />
      </Field>
      <Field label="New password" hint={`At least ${PASSWORD_MIN} characters.`}>
        <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
      </Field>
      <Field label="New password again">
        <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
      </Field>
      <Toggle checked={logoutOthers} onChange={setLogoutOthers} label="Log out my other devices" hint="Phones or computers where you are still signed in." />
      {error && <p role="alert" className="text-sm font-semibold text-[#b3261e]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
