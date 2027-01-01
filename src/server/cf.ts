/**
 * Minimal hand-written types for the Cloudflare bindings this Worker uses.
 * Kept local (no @cloudflare/workers-types globals) so they never clash with the DOM lib.
 */

export interface D1Meta {
  changes?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
  [key: string]: unknown;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  raw<T = unknown[]>(): Promise<T[]>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec?(sql: string): Promise<unknown>;
}

export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface Scheduled {
  scheduledTime: number;
  cron: string;
}

export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  DB: D1Database;
  MEDIA: D1Database;
  LOGIN_LIMIT?: RateLimit;
  ACCESS_LIMIT?: RateLimit;
  LIST_LIMIT?: RateLimit;
  /** Worker secret mixed into every password hash. */
  PASSWORD_PEPPER?: string;
  /** Worker secret used once, for the Super Admin's first sign-in. */
  SUPER_ADMIN_INITIAL_PASSWORD?: string;
  ASSETS: Fetcher;
  /** Optional photo storage in R2 (see r2.ts). All four secrets, or none. */
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  /** Only for local tests and EU-jurisdiction buckets. */
  R2_ENDPOINT?: string;
  /** Resend API key (sending only). Emails go out only with this key and a valid SITE_URL (email.ts). */
  RESEND_API_KEY?: string;
  /** Local tests only: a capture server on http://127.0.0.1:<port>/ or http://localhost:<port>/. Any other value is ignored. */
  RESEND_API_URL?: string;
  /** The site's fixed https address for links in emails (wrangler.jsonc "vars"). Links never use the request Host. */
  SITE_URL?: string;
}

/** The generated OpenNext handler (.open-next/worker.js default export). */
export interface NextHandler {
  fetch(request: Request, env: Env, ctx: Ctx): Promise<Response>;
}
