/** Small HTTP helpers: JSON responses, errors, cookies, same-origin check, body reading, security headers. */
import { limitKey } from "./ipkey";

/** Thrown anywhere in a route; turned into a JSON error response by the router. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  const h = new Headers(headers);
  h.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function err(status: number, message: string, extra?: Record<string, unknown>): Response {
  return json({ ...extra, error: message }, status);
}

/* ---------- cookies ---------- */

export const ADMIN_COOKIE = "__Host-vk_a";
export const CUSTOMER_COOKIE = "__Host-vk_c";

export function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = req.headers.get("cookie");
  if (!raw) return out;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

/** Session cookie: no Max-Age, so it ends when the browser closes. */
export function setCookie(name: typeof ADMIN_COOKIE | typeof CUSTOMER_COOKIE, value: string): string {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

/**
 * Device cookie: marks a browser that has signed in to a login before (signed, see routes/auth.ts).
 * It is not a session and grants nothing on its own; it only lets that browser past the
 * cross-IP sign-in cap. Kept on logout.
 */
export const DEVICE_COOKIE = "__Host-vk_d";

export function setDeviceCookie(value: string, maxAgeSec: number): string {
  return `${DEVICE_COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeSec)}`;
}

export function clearCookie(name: typeof ADMIN_COOKIE | typeof CUSTOMER_COOKIE): string {
  return `${name}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/* ---------- request checks ---------- */

/** CSRF guard for non-GET requests: Origin must match, or the browser says same-origin. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) return origin === new URL(req.url).origin;
  return req.headers.get("sec-fetch-site") === "same-origin";
}

/** Reads the body but stops as soon as it is over the cap (413 with `message`). */
export async function readCapped(req: Request, maxBytes: number, message: string): Promise<Uint8Array<ArrayBuffer>> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new ApiError(413, message);
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ApiError(413, message);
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

export async function readJson(req: Request, maxBytes = 65_536): Promise<Record<string, unknown>> {
  const type = req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(type)) throw new ApiError(403, "Send the request as JSON.");
  const buf = await readCapped(req, maxBytes, "That request is too large.");
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    throw new ApiError(400, "The request could not be read.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ApiError(400, "The request could not be read.");
  return data as Record<string, unknown>;
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? "unknown";
}

/** Lockout and rate-limit key for the client: the IPv4 address, or the IPv6 /64. Audit rows keep clientIp(). */
export function clientKey(req: Request): string {
  return limitKey(clientIp(req));
}

/* ---------- security headers ---------- */

const CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

const SECURITY_HEADERS: [string, string][] = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "same-origin"],
  ["X-Frame-Options", "DENY"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["Strict-Transport-Security", "max-age=31536000"],
  ["X-Robots-Tag", "noindex"],
  ["Content-Security-Policy", CSP],
];

/** `noStore` sets `private, no-store`; otherwise `cache`, when given, replaces the response's Cache-Control. */
export function withSecurityHeaders(res: Response, opts: { noStore: boolean; cache?: string }): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of SECURITY_HEADERS) out.headers.set(k, v);
  if (opts.noStore) out.headers.set("Cache-Control", "private, no-store");
  else if (opts.cache) out.headers.set("Cache-Control", opts.cache);
  return out;
}
