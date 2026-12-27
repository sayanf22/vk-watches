/**
 * Product photos. The vk-watches-media D1 database (binding MEDIA) lists every photo.
 * The file itself is in that row, or in R2 when the R2 secrets are set (see ../r2.ts),
 * and then the row's bytes are empty.
 *
 *  POST /api/admin/media   raw WebP or JPEG body (the panel resizes first), Super Admin and Staff.
 *                          Max 1,500,000 bytes, checked by magic bytes, id = SHA-256 of the bytes,
 *                          so the same photo uploaded twice is stored once. Answers {id, url}.
 *  GET  /api/media/<id>    public, no session (the id is an unguessable content hash).
 *                          Cached for a year; If-None-Match with the id answers 304 without D1.
 */
import type { Env } from "../cf";
import { ApiError, json } from "../http";
import { r2Store, storageError } from "../r2";
import { getAdmin } from "../session";

export const MAX_PHOTO_BYTES = 1_500_000;
export const MEDIA_PATH = /^\/api\/media\/([0-9a-f]{64})$/;
const CACHE = "public, max-age=31536000, immutable";

/** Reads the body but stops as soon as it is over the cap. */
async function readCapped(req: Request): Promise<Uint8Array<ArrayBuffer>> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_PHOTO_BYTES) throw new ApiError(413, "Photo is too big");
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PHOTO_BYTES) {
      await reader.cancel().catch(() => {});
      throw new ApiError(413, "Photo is too big");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

/** Mime type from the first bytes, or null when the file isn't a WebP or JPEG. */
function sniff(b: Uint8Array): "image/webp" | "image/jpeg" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

async function upload(req: Request, env: Env): Promise<Response> {
  const admin = await getAdmin(env, req);
  if (!admin) throw new ApiError(401, "Please sign in.");
  if (admin.role !== "super" && admin.role !== "staff") throw new ApiError(403, "This isn't part of your panel.");
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (type !== "image/webp" && type !== "image/jpeg") throw new ApiError(400, "That file isn't a photo");
  const bytes = await readCapped(req);
  const mime = sniff(bytes);
  if (!mime) throw new ApiError(400, "That file isn't a photo");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  let id = "";
  for (const b of digest) id += b.toString(16).padStart(2, "0");

  const store = r2Store(env);
  if (store) {
    let res: Response | null = null;
    try {
      res = await store.put(id, mime, bytes);
    } catch (e) {
      console.error("R2 upload error", e);
    }
    if (!res?.ok) throw await storageError(res);
    await res.body?.cancel();
  }
  const insert = env.MEDIA.prepare(
    `INSERT OR IGNORE INTO photos (id, mime, size, created_at, bytes) VALUES (?1, ?2, ?3, ?4, ${store ? "X''" : "?5"})`,
  );
  const row = [id, mime, bytes.byteLength, Date.now()];
  await (store ? insert.bind(...row) : insert.bind(...row, bytes)).run();
  return json({ id, url: `/api/media/${id}` });
}

/** True when If-None-Match names this photo ("<id>", W/"<id>", a list, or *). */
function matches(header: string | null, id: string): boolean {
  if (!header) return false;
  return header.split(",").some((t) => {
    const v = t.trim().replace(/^W\//, "").replace(/^"|"$/g, "");
    return v === id || v === "*";
  });
}

/**
 * Photos up to this size are read as hex text: D1 hands a BLOB to the Worker as a JSON
 * array of numbers, which costs far more CPU to parse than one string. Hex doubles the
 * size and a D1 value may be at most 2,000,000 bytes, so bigger photos use the BLOB.
 */
const HEX_MAX = 900_000;

const HEX = (() => {
  const t = new Uint8Array(128);
  for (let i = 0; i < 10; i++) t[48 + i] = i;
  for (let i = 0; i < 6; i++) t[65 + i] = t[97 + i] = 10 + i;
  return t;
})();

function fromHex(s: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(s.length >> 1);
  for (let i = 0, j = 0; i < out.length; i++, j += 2) out[i] = (HEX[s.charCodeAt(j)] << 4) | HEX[s.charCodeAt(j + 1)];
  return out;
}

/** GET /api/media/<64 hex>. Called by the router in index.ts for paths matching MEDIA_PATH. */
export async function serveMedia(req: Request, env: Env, id: string): Promise<Response> {
  const headers = { "Cache-Control": CACHE, ETag: `"${id}"` };
  if (matches(req.headers.get("if-none-match"), id)) return new Response(null, { status: 304, headers });
  const row = await env.MEDIA.prepare(
    `SELECT mime, length(bytes) AS stored,
       CASE WHEN size <= ${HEX_MAX} THEN hex(bytes) END AS hex, CASE WHEN size > ${HEX_MAX} THEN bytes END AS bytes
     FROM photos WHERE id = ?1`,
  )
    .bind(id)
    .first<{ mime: string; stored: number; hex: string | null; bytes: ArrayBuffer | number[] | null }>();
  if (!row) return json({ error: "Not found." }, 404);

  // In R2: pass the file straight through without reading it in the Worker.
  if (!row.stored) {
    const res = await r2Store(env)?.get(id);
    if (res?.ok) return new Response(res.body, { headers: { ...headers, "Content-Type": row.mime } });
    await res?.body?.cancel();
    console.error("R2 read failed", id, res?.status ?? "not set up");
    return res?.status === 404 ? json({ error: "Not found." }, 404) : json({ error: "Photo storage isn't reachable." }, 502);
  }
  // Large photos: D1 returns BLOBs as arrays of numbers (or an ArrayBuffer locally).
  const body =
    row.hex !== null ? fromHex(row.hex) : row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : Uint8Array.from(row.bytes ?? []);
  return new Response(body, { headers: { ...headers, "Content-Type": row.mime } });
}

export const mediaRoutes = {
  "POST /api/admin/media": upload,
};
