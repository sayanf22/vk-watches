// Sends one test email through Resend from the verified domain. Never prints the key.
// Usage: node scripts/resend-send-test.mjs <to> [env-file]
import { readFileSync } from "node:fs";

const to = process.argv[2];
const file = process.argv[3] ?? ".env.resend";
if (!to) {
  console.log("Usage: node scripts/resend-send-test.mjs <to> [env-file]");
  process.exit(1);
}
const env = {};
for (const line of readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const from = env.RESEND_FROM || "VK Watches <no-reply@vkwatches.in>";
const sentAt = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
const res = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json", "user-agent": "vk-watches-setup" },
  body: JSON.stringify({
    from,
    to: [to],
    subject: "VK Watches: test email",
    text: `This is a test email from the VK Watches website, sent ${sentAt} (India time).\n\nIf you can read this, email sending works. You don't need to do anything.`,
  }),
});
const body = await res.json().catch(() => ({}));
console.log(res.ok ? `PASS sent from ${from} to ${to} (id ${body.id})` : `FAIL ${res.status} ${body.message ?? body.name ?? ""}`);
process.exit(res.ok ? 0 : 1);
