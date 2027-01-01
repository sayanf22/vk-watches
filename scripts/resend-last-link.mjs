// Live check helper: shows the newest email Resend sent to <to>, with its /vk-admin#set= link.
// Use it only for throwaway test logins (for example delivered@resend.dev): the link sets that login's password.
// Needs a full-access key (a sending-only key can't list emails). Never prints the key.
// Usage: node scripts/resend-last-link.mjs <to> [env-file] [--api <base>]
//   env-file defaults to .env.r2; --api defaults to https://api.resend.com
//   (the tests use --api http://127.0.0.1:9125, the local mailbox in e2e/mailbox.py).
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const apiAt = args.indexOf("--api");
const base = (apiAt >= 0 ? args[apiAt + 1] ?? "" : "https://api.resend.com").replace(/\/+$/, "");
const rest = apiAt >= 0 ? args.filter((_, i) => i !== apiAt && i !== apiAt + 1) : args;
const [to, file = ".env.r2"] = rest;

if (!to || !to.includes("@")) {
  console.log("Usage: node scripts/resend-last-link.mjs <to> [env-file] [--api <base>]");
  process.exit(1);
}
// The key goes only to Resend or to a local test mailbox.
if (base !== "https://api.resend.com" && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) {
  console.log(`FAIL --api must be https://api.resend.com or http://127.0.0.1:<port> (got ${base || "nothing"})`);
  process.exit(1);
}

const env = {};
for (const line of readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const key = env.RESEND_API_KEY ?? "";
if (!key) {
  console.log(`FAIL RESEND_API_KEY is empty in ${file}.`);
  process.exit(1);
}

const headers = { authorization: `Bearer ${key}`, "user-agent": "vk-watches-setup" };
async function get(path) {
  const res = await fetch(base + path, { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(`FAIL ${path.split("?")[0]} answered ${res.status} ${body?.message ?? ""}`);
    if (res.status === 401 || res.status === 403) console.log("NOTE listing emails needs a full-access key (a sending-only key can't).");
    process.exit(1);
  }
  return body;
}

const want = to.trim().toLowerCase();
const list = await get("/emails?limit=20");
const hit = (list.data ?? []).find((e) => (Array.isArray(e.to) ? e.to : [e.to]).some((t) => String(t).toLowerCase() === want));
if (!hit) {
  console.log(`FAIL no email to ${to} among the last 20 emails.`);
  process.exit(1);
}
const mail = await get(`/emails/${encodeURIComponent(hit.id)}`);
const link = /https?:\/\/\S*\/vk-admin#set=[A-Za-z0-9_-]{43}/.exec(mail.text ?? "")?.[0] ?? null;
console.log(`Subject: ${mail.subject ?? hit.subject ?? ""}`);
console.log(`Sent: ${mail.created_at ?? hit.created_at ?? ""}`);
if (mail.last_event) console.log(`Status: ${mail.last_event}`);
console.log(link ? `Link: ${link}` : "Link: none (this email has no set-password link)");
