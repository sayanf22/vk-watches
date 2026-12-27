// Checks the R2 keys in .env.r2 (or the file given) against the real bucket:
// upload, read back, delete, and that the key can't reach other buckets.
// Never prints the keys. Usage: node scripts/r2-check.mjs [env-file]
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { AwsClient } from "aws4fetch";

const file = process.argv[2] ?? ".env.r2";
const env = {};
for (const line of readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = /^\s*(R2_[A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const missing = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].filter((k) => !env[k]);
if (missing.length) {
  console.log(`FAIL still empty in ${file}: ${missing.join(", ")}`);
  process.exit(1);
}

const endpoint = (env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
const client = new AwsClient({
  accessKeyId: env.R2_ACCESS_KEY_ID,
  secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  service: "s3",
  region: "auto",
  retries: 2,
});

let failed = 0;
const ok = (good, message) => {
  console.log(`${good ? "PASS" : "FAIL"} ${message}`);
  if (!good) failed++;
  return good;
};
const why = async (res) => `${res.status} ${/<Code>([^<]+)<\/Code>/.exec(await res.text().catch(() => ""))?.[1] ?? ""}`.trim();

const data = randomBytes(256);
const url = `${endpoint}/${env.R2_BUCKET}/check/${createHash("sha256").update(data).digest("hex")}`;

try {
  const put = await client.fetch(url, { method: "PUT", body: data, headers: { "content-type": "application/octet-stream" } });
  if (ok(put.ok, `upload a test file (${put.ok ? put.status : await why(put)})`)) {
    const get = await client.fetch(url);
    ok(get.ok && data.equals(Buffer.from(await get.arrayBuffer())), `read it back, byte for byte (${get.status})`);
    const del = await client.fetch(url, { method: "DELETE" });
    ok(del.ok, `delete it (${del.status})`);
    const gone = await client.fetch(url);
    ok(gone.status === 404, `it is gone afterwards (${gone.status})`);
    await gone.text();
    // A key limited to one bucket gets 403 for any other name; an all-buckets key gets 404.
    const other = await client.fetch(`${endpoint}/vk-scope-check-${randomBytes(6).toString("hex")}?list-type=2&max-keys=0`);
    console.log(
      other.status === 403
        ? "PASS the key is limited to this bucket"
        : `NOTE the key is not limited to one bucket (${other.status}); create one for ${env.R2_BUCKET} only`,
    );
    await other.text();
  }
} catch (e) {
  ok(false, `could not reach ${endpoint.replace(env.R2_ACCOUNT_ID, "<account>")}: ${e.cause?.code ?? e.message}. Check R2_ACCOUNT_ID.`);
}
console.log(failed ? `\n${failed} FAILED` : "\nALL PASS");
process.exit(failed ? 1 : 0);
