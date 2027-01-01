/** Super Admin: Staff and Accounts logins. Passwords are hashed here and never sent back. */
import { PASSWORD_MIN } from "../../lib/admin/model";
import { hashPassword } from "../crypto";
import { ApiError } from "../http";
import { pepperOf } from "../routes/auth";
import { Tx, VER } from "../tx";
import { bool, id, login, oneOf, str } from "../validate";
import { actorOf, SUPER, type Action, type ActionCtx } from "./types";

const ROLES = ["staff", "accounts"] as const;

/** Adds "end every open session of this login" to tx. */
function endUserSessions(tx: Tx, c: ActionCtx, userId: string): void {
  tx.add(`UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER} WHERE user_id = ?2 AND ended_at IS NULL`, c.now, userId);
}

async function member(c: ActionCtx, memberId: string) {
  const row = await c.env.DB.prepare("SELECT id, role, name, login, active FROM users WHERE id = ?1 AND role <> 'super'")
    .bind(memberId)
    .first<{ id: string; role: string; name: string; login: string; active: number }>();
  if (!row) throw new ApiError(404, "This login was deleted.");
  return row;
}

async function loginFree(c: ActionCtx, loginId: string, exceptId: string | null): Promise<void> {
  const row = await c.env.DB.prepare("SELECT id FROM users WHERE login = ?1").bind(loginId).first<{ id: string }>();
  if (row && row.id !== exceptId) throw new ApiError(409, "This login ID is taken.");
}

const password = (v: unknown) => str(v, "Password", PASSWORD_MIN, 200, false);

const create: Action = {
  roles: SUPER,
  async run(c, input) {
    const name = str(input.name, "Name", 2, 40);
    const loginId = login(input.login, "Email or login ID");
    const role = oneOf(input.role, "Role", ROLES);
    const pw = password(input.password);
    await loginFree(c, loginId, null);
    const hash = await hashPassword(pw, pepperOf(c.env));
    const newId = crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    tx.add(
      `INSERT INTO users (id, role, name, login, pass_hash, active, created_at, ver) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ${VER})`,
      newId, role, name, loginId, hash, c.now,
    );
    tx.audit(actorOf(c), "team.create", newId, { name, login: loginId, role }, c.ip);
    await tx.run();
    return { ok: true, id: newId };
  },
};

const update: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const name = str(input.name, "Name", 2, 40);
    const loginId = login(input.login, "Email or login ID");
    const role = oneOf(input.role, "Role", ROLES);
    const active = bool(input.active, "Login is on");
    const old = await member(c, memberId);
    await loginFree(c, loginId, memberId);
    const tx = new Tx(c.env.DB).bump();
    tx.add(`UPDATE users SET name = ?1, login = ?2, role = ?3, active = ?4, ver = ${VER} WHERE id = ?5`, name, loginId, role, active ? 1 : 0, memberId);
    // Turned off, or a different role: open sessions end so the new rights apply at once.
    if (!active || role !== old.role) endUserSessions(tx, c, memberId);
    tx.audit(actorOf(c), "team.update", memberId, { name, login: loginId, role, active }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const setPassword: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const pw = password(input.password);
    const logout = input.logout === undefined ? false : bool(input.logout, "Log them out");
    const m = await member(c, memberId);
    const hash = await hashPassword(pw, pepperOf(c.env));
    const tx = new Tx(c.env.DB).bump();
    tx.add(`UPDATE users SET pass_hash = ?1, ver = ${VER} WHERE id = ?2`, hash, memberId);
    if (logout) endUserSessions(tx, c, memberId);
    // Lifts every sign-in lock on this login: the password-change key, the cross-IP cap and the
    // per-IP "login:<id>|<ip>" keys (a key range, not LIKE: a login may contain "_").
    tx.add(
      "DELETE FROM auth_failures WHERE key IN (?1, ?2) OR (key >= ?3 AND key < ?4)",
      `login:${m.login}`, `login-all:${m.login}`, `login:${m.login}|`, `login:${m.login}}`,
    );
    tx.audit(actorOf(c), "team.password", memberId, { logout }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const remove: Action = {
  roles: SUPER,
  async run(c, input) {
    const memberId = id(input.id, "Login");
    const old = await member(c, memberId);
    const tx = new Tx(c.env.DB).bump();
    endUserSessions(tx, c, memberId);
    tx.add("DELETE FROM users WHERE id = ?1 AND role <> 'super'", memberId);
    tx.tomb("users", memberId);
    tx.audit(actorOf(c), "team.delete", memberId, { name: old.name, login: old.login }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

export const teamActions: Record<string, Action> = {
  "team.create": create,
  "team.update": update,
  "team.password": setPassword,
  "team.delete": remove,
};
