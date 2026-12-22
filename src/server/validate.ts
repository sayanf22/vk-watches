/**
 * Input validators. Each returns the clean value or throws a 400 ApiError with a
 * plain-language message the panel can show as is.
 */
import { isValidMobile } from "../lib/admin/customers";
import { ApiError } from "./http";

const bad = (message: string): never => {
  throw new ApiError(400, message);
};

export function str(v: unknown, label: string, min: number, max: number, trim = true): string {
  if (typeof v !== "string") return bad(`${label} is missing.`);
  const s = trim ? v.trim() : v;
  if (s.length < min) return bad(min <= 1 ? `${label} is missing.` : `${label} needs at least ${min} characters.`);
  if (s.length > max) return bad(`${label} can have at most ${max} characters.`);
  return s;
}

export function int(v: unknown, label: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v)) return bad(`${label} must be a whole number.`);
  if (v < min || v > max) return bad(`${label} must be between ${min} and ${max}.`);
  return v;
}

export function bool(v: unknown, label: string): boolean {
  if (typeof v !== "boolean") return bad(`${label} must be yes or no.`);
  return v;
}

export function oneOf<T extends string>(v: unknown, label: string, options: readonly T[]): T {
  if (typeof v !== "string" || !options.includes(v as T)) return bad(`${label} is not a valid choice.`);
  return v as T;
}

const ID = /^[A-Za-z0-9_-]{1,40}$/;
export function id(v: unknown, label = "Id"): string {
  if (typeof v !== "string" || !ID.test(v)) return bad(`${label} is not valid.`);
  return v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: unknown, label = "Id"): string {
  if (typeof v !== "string" || !UUID.test(v)) return bad(`${label} is not valid.`);
  return v.toLowerCase();
}

export function mobile(v: unknown, label = "Mobile number"): string {
  if (typeof v !== "string" || !isValidMobile(v)) return bad(`Enter a valid 10-digit ${label.toLowerCase()}.`);
  return v;
}

const LOGIN = /^[a-z0-9][a-z0-9._@+-]{2,63}$/;
/** Email address or simple login ID, lower-cased. */
export function login(v: unknown, label = "Login ID"): string {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!LOGIN.test(s)) return bad(`${label} must be 3 to 64 letters, numbers or . _ @ + - and start with a letter or number.`);
  return s;
}

export function arrayOf<T>(v: unknown, label: string, max: number, each: (item: unknown, i: number) => T): T[] {
  if (!Array.isArray(v)) return bad(`${label} is missing.`);
  if (v.length > max) return bad(`${label} can have at most ${max} items.`);
  return v.map(each);
}
