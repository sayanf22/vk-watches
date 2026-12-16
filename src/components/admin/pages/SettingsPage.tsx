"use client";

import { useState } from "react";
import { endSessions, resetDemoData, useDB, writeDB } from "@/lib/admin/db";
import { digits10, formatPhone } from "@/lib/settings";
import { useAdminSession } from "@/lib/admin/auth";
import { Button, Card, CardHeader, ConfirmButton, Field, Input, PageHeader, Toggle, toast } from "../ui";

export function SettingsPage() {
  const db = useDB();
  if (!db) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Contact details on the website and your own login." />
      <div className="grid gap-6 xl:grid-cols-2">
        <ContactForm key={JSON.stringify(db.settings)} />
        <div className="flex flex-col gap-6">
          <PasswordForm />
          <DemoTools />
        </div>
      </div>
    </div>
  );
}

function ContactForm() {
  const db = useDB()!;
  const [phone, setPhone] = useState(db.settings.phone);
  const [waUrl, setWaUrl] = useState(db.settings.whatsappUrl);
  const [waNum, setWaNum] = useState(db.settings.whatsappNumber);
  const [tried, setTried] = useState(false);
  const errs = {
    phone: digits10(phone).length !== 10 ? "Enter a 10-digit number." : null,
    waUrl: !/^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//.test(waUrl.trim()) ? "Use a WhatsApp link starting with https://wa.me/" : null,
    waNum: digits10(waNum).length !== 10 ? "Enter a 10-digit WhatsApp number." : null,
  };
  const save = () => {
    setTried(true);
    if (errs.phone || errs.waUrl || errs.waNum) return;
    writeDB((d) => {
      d.settings.phone = digits10(phone);
      d.settings.whatsappUrl = waUrl.trim();
      d.settings.whatsappNumber = digits10(waNum);
    });
    toast("Contact details saved. The website shows them now.");
  };
  return (
    <Card>
      <CardHeader title="Contact on the website" />
      <div className="flex flex-col gap-5 p-5">
        <Field label="Phone number" error={tried ? errs.phone : null} hint={`Shown as ${formatPhone(phone)} on the website footer.`}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, "").slice(0, 16))} inputMode="tel" />
        </Field>
        <Field label="WhatsApp link" error={tried ? errs.waUrl : null} hint="Used by the WhatsApp button in the footer.">
          <Input value={waUrl} onChange={(e) => setWaUrl(e.target.value.slice(0, 200))} inputMode="url" spellCheck={false} />
        </Field>
        <Field label="WhatsApp number for product enquiries" error={tried ? errs.waNum : null} hint="The Enquire button on each watch opens a chat with this number, with the watch name and code filled in.">
          <Input value={waNum} onChange={(e) => setWaNum(e.target.value.replace(/[^\d+ ]/g, "").slice(0, 16))} inputMode="tel" />
        </Field>
        <div className="flex justify-end">
          <Button onClick={save}>Save contact details</Button>
        </div>
      </div>
    </Card>
  );
}

function PasswordForm() {
  const db = useDB()!;
  const me = useAdminSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [logoutOthers, setLogoutOthers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    if (current !== db.superAdmin.password) return setError("Your current password is wrong.");
    if (next.length < 8) return setError("New password needs at least 8 characters.");
    if (next !== again) return setError("The two new passwords don't match.");
    writeDB((d) => {
      d.superAdmin.password = next;
    });
    if (logoutOthers && me) endSessions((s) => s.kind === "super" && s.id !== me.sessionId);
    setCurrent("");
    setNext("");
    setAgain("");
    setError(null);
    toast("Password changed");
  };
  return (
    <Card>
      <CardHeader title="Your login" />
      <div className="flex flex-col gap-5 p-5">
        <Field label="Login email" hint="This is the Super Admin login.">
          <Input value={db.superAdmin.email} disabled />
        </Field>
        <Field label="Current password">
          <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="New password">
            <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="New password again">
            <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <Toggle checked={logoutOthers} onChange={setLogoutOthers} label="Log out my other devices" />
        {error && <p className="text-sm font-semibold text-[#b3261e]">{error}</p>}
        <div className="flex justify-end">
          <Button onClick={save}>Change password</Button>
        </div>
      </div>
    </Card>
  );
}

function DemoTools() {
  const db = useDB()!;
  return (
    <Card className="border-dashed border-sky">
      <CardHeader title="Demo only" />
      <div className="flex flex-col gap-4 p-5">
        <Toggle
          checked={db.settings.autoApprove}
          onChange={(v) =>
            writeDB((d) => {
              d.settings.autoApprove = v;
            })
          }
          label="Approve everyone by itself after 5 seconds"
          hint="Handy for trying the website alone. Not part of the real system."
        />
        <ConfirmButton
          variant="danger"
          confirmText="Tap again to reset everything"
          onConfirm={() => {
            resetDemoData();
            toast("Demo data reset");
          }}
        >
          Reset demo data
        </ConfirmButton>
      </div>
    </Card>
  );
}
