/** Shared types for admin actions (POST /api/admin/action). */
import type { Env } from "../cf";
import type { AdminCtx, AdminRole } from "../session";

export interface ActionCtx {
  env: Env;
  admin: AdminCtx;
  ip: string;
  now: number;
  /** "Priya (Accounts)", stored on records. */
  byLine: string;
}

export type Input = Record<string, unknown>;

export interface Action {
  roles: AdminRole[];
  run(ctx: ActionCtx, input: Input): Promise<unknown>;
}

/** Role groups from the server role matrix in plan.md. */
export const SUPER: AdminRole[] = ["super"];
export const CATALOGUE: AdminRole[] = ["super", "staff"];
export const BOOKS: AdminRole[] = ["super", "accounts"];

export const actorOf = (c: ActionCtx) => ({ userId: c.admin.userId, byLine: c.byLine });
