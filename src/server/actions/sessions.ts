/** Super Admin, Who's online: add time to a customer, log anyone out. */
import { EXTENSIONS } from "../../lib/admin/model";
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { id, int, uuid } from "../validate";
import { actorOf, SUPER, type Action } from "./types";

const ALLOWED_MS = EXTENSIONS.map((x) => x.ms);

const extend: Action = {
  roles: SUPER,
  async run(c, input) {
    const sessionId = uuid(input.sessionId, "Session");
    const ms = int(input.ms, "Extra time", 1, 86_400_000);
    if (!ALLOWED_MS.includes(ms)) throw new ApiError(400, "Pick +30 min, +1 h or +2 h.");
    const tx = new Tx(c.env.DB).bump();
    const upd = tx.add(
      `UPDATE sessions SET expires_at = MAX(?1, expires_at) + ?2, ver = ${VER}
       WHERE id = ?3 AND kind = 'customer' AND ended_at IS NULL AND expires_at IS NOT NULL AND expires_at > ?1`,
      c.now, ms, sessionId,
    );
    const sel = tx.add("SELECT expires_at FROM sessions WHERE id = ?1", sessionId);
    tx.audit(actorOf(c), "sessions.extend", sessionId, { ms }, c.ip);
    const res = await tx.run();
    if (!res[upd].meta.changes) throw new ApiError(409, "This visit has already ended.");
    const row = res[sel].results[0] as { expires_at: number } | undefined;
    return { ok: true, expiresAt: row?.expires_at ?? null };
  },
};

const end: Action = {
  roles: SUPER,
  async run(c, input) {
    const sessionId = uuid(input.sessionId, "Session");
    if (sessionId === c.admin.sessionId) throw new ApiError(400, "Use Log out to end your own session.");
    const tx = new Tx(c.env.DB).bump();
    const upd = tx.add(`UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER} WHERE id = ?2 AND ended_at IS NULL`, c.now, sessionId);
    tx.audit(actorOf(c), "sessions.end", sessionId, undefined, c.ip);
    const res = await tx.run();
    return { ok: true, count: res[upd].meta.changes ?? 0 };
  },
};

const endAllCustomers: Action = {
  roles: SUPER,
  async run(c) {
    const tx = new Tx(c.env.DB).bump();
    const upd = tx.add(
      `UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER}
       WHERE kind = 'customer' AND ended_at IS NULL AND (expires_at IS NULL OR expires_at > ?1)`,
      c.now,
    );
    tx.audit(actorOf(c), "sessions.endAllCustomers", null, undefined, c.ip);
    const res = await tx.run();
    return { ok: true, count: res[upd].meta.changes ?? 0 };
  },
};

const endMember: Action = {
  roles: SUPER,
  async run(c, input) {
    const userId = id(input.userId, "Login");
    if (userId === c.admin.userId) throw new ApiError(400, "Use Log out to end your own session.");
    const tx = new Tx(c.env.DB).bump();
    const upd = tx.add(
      `UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER} WHERE user_id = ?2 AND kind <> 'customer' AND ended_at IS NULL`,
      c.now, userId,
    );
    tx.audit(actorOf(c), "sessions.endMember", userId, undefined, c.ip);
    const res = await tx.run();
    return { ok: true, count: res[upd].meta.changes ?? 0 };
  },
};

export const sessionActions: Record<string, Action> = {
  "sessions.extend": extend,
  "sessions.end": end,
  "sessions.endAllCustomers": endAllCustomers,
  "sessions.endMember": endMember,
};
