// Checks the Resend key in .env.resend: is it valid, which domains exist and are they verified.
// Never prints the key. Usage: node scripts/resend-check.mjs [env-file]
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? ".env.resend";
const env = {};
for (const line of readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const key = env.RESEND_API_KEY ?? "";
if (!key) {
  console.log(`FAIL RESEND_API_KEY is empty in ${file}. Paste it and press Ctrl+S.`);
  process.exit(1);
}
console.log(/^re_[A-Za-z0-9_]{20,}$/.test(key) ? "PASS key looks like a Resend key" : `NOTE key does not look like re_... (length ${key.length})`);

const res = await fetch("https://api.resend.com/domains", { headers: { authorization: `Bearer ${key}`, "user-agent": "vk-watches-setup" } });
const body = await res.json().catch(() => ({}));
if (res.status === 401 || res.status === 403) {
  // A sending-only key can't list domains; that is expected and safer.
  const msg = body?.message ?? body?.name ?? "";
  console.log(
    /restricted|sending access|permission/i.test(msg)
      ? "PASS key is valid and limited to sending (it can't list domains). Domain check must be done in the Resend dashboard."
      : `FAIL Resend refused the key (${res.status} ${msg})`,
  );
  process.exit(/restricted|sending access|permission/i.test(msg) ? 0 : 1);
}
if (!res.ok) {
  console.log(`FAIL Resend answered ${res.status} ${body?.message ?? ""}`);
  process.exit(1);
}
const domains = body.data ?? [];
console.log(domains.length ? "Domains:" : "NOTE no domain added in this Resend account");
for (const d of domains) console.log(`  ${d.name}  status=${d.status}  region=${d.region ?? "?"}`);
