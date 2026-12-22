/** audit_log rows: who did what, to which record, from which IP. Write-only (read with d1 execute). */
import type { D1Database, D1PreparedStatement } from "./cf";

export interface Actor {
  userId: string | null;
  byLine: string;
}

export interface AuditEntry {
  actor: Actor | null;
  action: string;
  target?: string | null;
  detail?: unknown;
  ip?: string | null;
}

export function auditStmt(db: D1Database, e: AuditEntry, at = Date.now()): D1PreparedStatement {
  const detail = e.detail === undefined ? null : JSON.stringify(e.detail).slice(0, 1000);
  return db
    .prepare("INSERT INTO audit_log (at, user_id, by_line, action, target, detail, ip) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(at, e.actor?.userId ?? null, e.actor?.byLine ?? "", e.action, e.target ?? null, detail, e.ip ?? null);
}

/** Writes one audit row on its own (for events outside a Tx, like a failed sign-in). */
export async function audit(db: D1Database, e: AuditEntry): Promise<void> {
  await auditStmt(db, e).run();
}
