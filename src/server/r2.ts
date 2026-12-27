/**
 * Optional photo storage in an R2 bucket, reached over R2's S3 API with an access key.
 * The bucket can therefore belong to a different Cloudflare account from this Worker.
 *
 * Set up with four Worker secrets: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY, R2_BUCKET. With none of them set, photos stay in the MEDIA D1
 * database. R2_ENDPOINT is only for local tests (and for EU-jurisdiction buckets).
 */
import { AwsClient } from "aws4fetch";
import type { Env } from "./cf";
import { ApiError } from "./http";

const KEYS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

/** Signing keys change once a day; keeping them saves CPU on every photo request. */
const signingKeys = new Map<string, ArrayBuffer>();

export interface PhotoStore {
  /** `id` is the SHA-256 hex of `bytes`; it is also sent as the payload hash. */
  put(id: string, mime: string, bytes: Uint8Array<ArrayBuffer>): Promise<Response>;
  get(id: string): Promise<Response>;
  del(id: string): Promise<Response>;
}

/** null = R2 is not set up. Throws when only some of the secrets are there. */
export function r2Store(env: Env): PhotoStore | null {
  const missing = KEYS.filter((k) => !env[k]?.trim());
  if (missing.length === KEYS.length) return null;
  if (missing.length) throw new ApiError(500, `Photo storage is not set up completely. Missing: ${missing.join(", ")}.`);

  const value = (k: (typeof KEYS)[number]) => env[k]!.trim();
  const endpoint = (env.R2_ENDPOINT?.trim() || `https://${value("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
  const client = new AwsClient({
    accessKeyId: value("R2_ACCESS_KEY_ID"),
    secretAccessKey: value("R2_SECRET_ACCESS_KEY"),
    service: "s3",
    region: "auto",
    retries: 2,
    cache: signingKeys,
  });
  const url = (id: string) => `${endpoint}/${value("R2_BUCKET")}/photos/${id}`;

  return {
    put: (id, mime, bytes) =>
      client.fetch(url(id), { method: "PUT", body: bytes, headers: { "content-type": mime, "x-amz-content-sha256": id } }),
    get: (id) => client.fetch(url(id)),
    del: (id) => client.fetch(url(id), { method: "DELETE" }),
  };
}

/** Turns a failed upload into a message the person setting it up can act on. */
export async function storageError(res: Response | null): Promise<ApiError> {
  const code = res ? (/<Code>([^<]+)<\/Code>/.exec(await res.text().catch(() => ""))?.[1] ?? "") : "";
  console.error("R2 upload failed", res?.status ?? "no response", code);
  if (res?.status === 401 || res?.status === 403) return new ApiError(502, "Photo storage refused the access key. Check the R2 secrets.");
  if (res?.status === 404) return new ApiError(502, "Photo storage bucket not found. Check R2_BUCKET and R2_ACCOUNT_ID.");
  return new ApiError(502, "Couldn't save the photo. Please try again.");
}
