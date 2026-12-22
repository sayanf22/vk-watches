/**
 * POST /api/admin/action  body {type: "<name>", input: {...}}
 *
 * One endpoint for every panel change. The router (same-origin is checked in index.ts):
 * admin session required (401), known type (400), role allowed (403), then the action
 * validates its input and writes one atomic batch with an audit row.
 * Add new areas by spreading their maps into ACTIONS.
 */
import type { Env } from "../cf";
import { ApiError, clientIp, json, readJson } from "../http";
import { getAdmin } from "../session";
import { customerActions } from "./customers";
import { listActions } from "./lists";
import { moneyActions } from "./money";
import { productActions } from "./products";
import { saleActions } from "./sales";
import { sessionActions } from "./sessions";
import { settingsActions } from "./settings";
import { stockActions } from "./stock";
import { teamActions } from "./team";
import type { Action, Input } from "./types";

const ACTIONS: Record<string, Action> = {
  ...settingsActions,
  ...teamActions,
  ...sessionActions,
  ...listActions,
  ...customerActions,
  ...productActions,
  ...stockActions,
  ...saleActions,
  ...moneyActions,
};

async function action(req: Request, env: Env): Promise<Response> {
  const admin = await getAdmin(env, req);
  if (!admin) throw new ApiError(401, "Please sign in.");
  const body = await readJson(req);
  const type = typeof body.type === "string" ? body.type : "";
  const def = Object.prototype.hasOwnProperty.call(ACTIONS, type) ? ACTIONS[type] : undefined;
  if (!def) throw new ApiError(400, "Unknown action.");
  if (!def.roles.includes(admin.role)) throw new ApiError(403, "This isn't part of your panel.");
  const input: Input = body.input && typeof body.input === "object" && !Array.isArray(body.input) ? (body.input as Input) : {};
  const result = await def.run({ env, admin, ip: clientIp(req), now: Date.now(), byLine: admin.byLine }, input);
  return json(result ?? { ok: true });
}

export const actionRoutes = {
  "POST /api/admin/action": action,
};
