/**
 * Write batch builder. One Tx = one D1 batch = one atomic transaction.
 *
 *   const tx = new Tx(env.DB).bump();
 *   tx.add(`UPDATE users SET name = ?1, ver = ${VER} WHERE id = ?2`, name, id);
 *   tx.audit(actor, "team.update", id, { name }, ip);
 *   await tx.run();
 *
 * bump() is always the first statement, so every row written later in the batch
 * can take ver = VER (the new seq). Deleted rows get a tombstone so sync removes them.
 */
import { auditStmt, type Actor } from "./audit";
import type { D1Database, D1PreparedStatement, D1Result } from "./cf";
import { ApiError } from "./http";

/** The seq value of the current batch, for `ver = ${VER}`. */
export const VER = "(SELECT v FROM meta WHERE k='seq')";

export class Tx {
  private stmts: D1PreparedStatement[] = [];
  private bumped = false;

  constructor(private db: D1Database) {}

  /** Bumps seq (and cat_seq when the change shows in the customer catalogue). */
  bump(opts: { catalogue?: boolean } = {}): this {
    if (this.bumped) return this;
    this.bumped = true;
    const sql = opts.catalogue
      ? "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq')"
      : "UPDATE meta SET v = v + 1 WHERE k = 'seq'";
    this.stmts.unshift(this.db.prepare(sql));
    return this;
  }

  /** Adds a statement; returns its index in run()'s results. */
  add(sql: string, ...params: unknown[]): number {
    this.stmts.push(params.length ? this.db.prepare(sql).bind(...params) : this.db.prepare(sql));
    return this.stmts.length - 1;
  }

  tomb(tbl: string, rowId: string): this {
    this.add(
      `INSERT INTO tombstones (id, tbl, row_id, ver) VALUES (?1, ?2, ?3, ${VER}) ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
      `${tbl}:${rowId}`,
      tbl,
      rowId,
    );
    return this;
  }

  audit(actor: Actor | null, action: string, target: string | null, detail: unknown, ip: string | null): this {
    this.stmts.push(auditStmt(this.db, { actor, action, target, detail, ip }));
    return this;
  }

  get size(): number {
    return this.stmts.length;
  }

  async run(): Promise<D1Result[]> {
    if (!this.stmts.length) return [];
    try {
      return await this.db.batch(this.stmts);
    } catch (e) {
      throw friendlyDbError(e);
    }
  }
}

/**
 * Maps D1 constraint errors to API errors. UNIQUE errors carry `table` (and `column`)
 * so the action can say which name is taken. Anything else is returned unchanged.
 */
export function friendlyDbError(e: unknown): unknown {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("stock_nonneg")) return new ApiError(409, "Not enough stock for that.");
  const m = /UNIQUE constraint failed: ([A-Za-z_]+)\.([A-Za-z_]+)/.exec(msg);
  if (m) return new ApiError(409, "That already exists.", { table: m[1], column: m[2] });
  if (msg.includes("UNIQUE constraint failed")) return new ApiError(409, "That already exists.");
  return e;
}
