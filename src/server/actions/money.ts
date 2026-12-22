/**
 * Money Manager (Super Admin, Accounts): entries, transfers, accounts, categories,
 * budgets and repeating entries. Same rules as the Money Manager forms:
 *  - Entries posted by Sales and Returns (source 'sale' / 'refund') can't be changed here.
 *  - Income and expense need a category of the same kind; a transfer needs two different accounts.
 *  - Accounts and categories in use can't be deleted; system categories never.
 *  - A repeating entry posts each due date once: occurrence `${id}:${India day}` is unique
 *    in txns and posts use INSERT OR IGNORE, so the cron and the Money page can race safely.
 */
import { dueDates } from "../../lib/admin/money";
import type { Repeat, TxnKind } from "../../lib/admin/model";
import type { Env } from "../cf";
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { bool, id, int, oneOf, str, uuid } from "../validate";
import { actorOf, BOOKS, type Action, type ActionCtx, type Input } from "./types";

const KINDS = ["income", "expense", "transfer"] as const;
const GROUPS = ["cash", "bank", "wallet", "card"] as const;
const REPEATS = ["weekly", "monthly", "yearly"] as const;
/** 1 Jan 2000 .. 1 Jan 2100 (ms). */
const MIN_AT = 946_684_800_000;
const MAX_AT = 4_102_444_800_000;
const LOCKED = "Change this from Sales or Returns.";

const optStr = (v: unknown, label: string, max: number) => (v === undefined || v === null ? "" : str(v, label, 0, max));

interface Money {
  kind: TxnKind;
  amount: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  note: string;
}

function moneyFields(input: Input): Money {
  const kind = oneOf(input.kind, "Type", KINDS);
  const accountId = id(input.accountId, "Account");
  const toAccountId = kind === "transfer" ? id(input.toAccountId, "To account") : null;
  if (toAccountId && toAccountId === accountId) throw new ApiError(400, "Pick a different account to send to.");
  const categoryId = kind === "transfer" ? null : input.categoryId ? id(input.categoryId, "Category") : null;
  if (kind !== "transfer" && !categoryId) throw new ApiError(400, "Pick a category.");
  return {
    kind,
    amount: int(input.amount, "Amount", 1, 100_000_000),
    accountId,
    toAccountId,
    categoryId,
    note: optStr(input.note, "Note", 200),
  };
}

/** Accounts must exist; the category must exist and match the kind (system ones only if kept as they were). */
async function checkMoneyRefs(c: ActionCtx, m: Money, keepCategory: string | null = null): Promise<void> {
  const db = c.env.DB;
  const accIds = [m.accountId, ...(m.toAccountId ? [m.toAccountId] : [])];
  const [accs, cat] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM accounts WHERE id IN (${accIds.map((_, i) => `?${i + 1}`).join(", ")})`).bind(...accIds),
    db.prepare("SELECT kind, system FROM money_categories WHERE id = ?1").bind(m.categoryId ?? ""),
  ]);
  if ((accs.results[0] as { n: number }).n !== accIds.length) throw new ApiError(400, "That account was deleted. Pick another one.");
  if (m.categoryId) {
    const row = cat.results[0] as { kind: string; system: number } | undefined;
    if (!row || row.kind !== m.kind) throw new ApiError(400, "Pick a category.");
    if (row.system && m.categoryId !== keepCategory) throw new ApiError(400, "Sales and Sales refunds fill in by themselves. Pick another category.");
  }
}

/* ---------- entries ---------- */

const saveTxn: Action = {
  roles: BOOKS,
  async run(c, input) {
    const txnId = uuid(input.id, "Entry");
    const m = moneyFields(input);
    const at = int(input.at, "Date", MIN_AT, MAX_AT);
    const old = await c.env.DB.prepare("SELECT source, category_id AS categoryId FROM txns WHERE id = ?1").bind(txnId).first<{ source: string; categoryId: string | null }>();
    if (old && (old.source === "sale" || old.source === "refund")) throw new ApiError(409, LOCKED);
    await checkMoneyRefs(c, m, old?.categoryId ?? null);
    const tx = new Tx(c.env.DB).bump();
    const i = old
      ? tx.add(
          `UPDATE txns SET at = ?1, kind = ?2, amount = ?3, account_id = ?4, to_account_id = ?5, category_id = ?6, note = ?7, ver = ${VER}
           WHERE id = ?8 AND source IN ('manual', 'recurring')`,
          at, m.kind, m.amount, m.accountId, m.toAccountId, m.categoryId, m.note, txnId,
        )
      : tx.add(
          `INSERT INTO txns (id, at, kind, amount, account_id, to_account_id, category_id, note, source, by_line, ver)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'manual', ?9, ${VER})`,
          txnId, at, m.kind, m.amount, m.accountId, m.toAccountId, m.categoryId, m.note, c.byLine,
        );
    tx.audit(actorOf(c), "txn.save", txnId, { ...m, at, created: !old }, c.ip);
    let res;
    try {
      res = await tx.run();
    } catch (e) {
      // Same id sent twice at once (a retry): the first one saved it.
      if (!old && e instanceof ApiError && e.extra?.table === "txns") return { ok: true, id: txnId };
      throw e;
    }
    if (!res[i].meta.changes) throw new ApiError(404, "This entry was deleted.");
    return { ok: true, id: txnId };
  },
};

const deleteTxn: Action = {
  roles: BOOKS,
  async run(c, input) {
    const txnId = uuid(input.id, "Entry");
    const old = await c.env.DB.prepare("SELECT source FROM txns WHERE id = ?1").bind(txnId).first<{ source: string }>();
    if (!old) throw new ApiError(404, "This entry was already deleted.");
    if (old.source === "sale" || old.source === "refund") throw new ApiError(409, LOCKED);
    const tx = new Tx(c.env.DB).bump();
    const del = tx.add("DELETE FROM txns WHERE id = ?1 AND source IN ('manual', 'recurring')", txnId);
    tx.tomb("txns", txnId);
    tx.audit(actorOf(c), "txn.delete", txnId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(404, "This entry was already deleted.");
    return { ok: true };
  },
};

/* ---------- accounts ---------- */

const ACCOUNT_USED = `EXISTS (SELECT 1 FROM txns WHERE account_id = ?1 OR to_account_id = ?1)
  OR EXISTS (SELECT 1 FROM recurring WHERE account_id = ?1 OR to_account_id = ?1)
  OR EXISTS (SELECT 1 FROM payment_modes WHERE account_id = ?1)`;

const saveAccount: Action = {
  roles: BOOKS,
  async run(c, input) {
    const accId = input.id === undefined || input.id === null ? null : id(input.id, "Account");
    const name = str(input.name, "Name", 2, 30);
    const group = oneOf(input.group, "Type", GROUPS);
    const opening = int(input.openingBalance ?? 0, "Opening balance", -1_000_000_000, 10_000_000_000);
    const active = input.active === undefined ? true : bool(input.active, "In use");
    const dup = await c.env.DB.prepare("SELECT id FROM accounts WHERE name = ?1 COLLATE NOCASE AND id <> ?2").bind(name, accId ?? "").first();
    if (dup) throw new ApiError(409, "An account has this name already.");
    const newId = accId ?? crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    const i = accId
      ? tx.add(`UPDATE accounts SET name = ?1, grp = ?2, opening_balance = ?3, active = ?4, ver = ${VER} WHERE id = ?5`, name, group, opening, active ? 1 : 0, accId)
      : tx.add(
          `INSERT INTO accounts (id, name, grp, opening_balance, active, created_at, ver) VALUES (?1, ?2, ?3, ?4, 1, ?5, ${VER})`,
          newId, name, group, opening, c.now,
        );
    tx.audit(actorOf(c), "account.save", newId, { name, group, opening, active }, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This account was deleted.");
    return { ok: true, id: newId };
  },
};

const deleteAccount: Action = {
  roles: BOOKS,
  async run(c, input) {
    const accId = id(input.id, "Account");
    const used = await c.env.DB.prepare(`SELECT ${ACCOUNT_USED} AS used`).bind(accId).first<{ used: number }>();
    if (used?.used) throw new ApiError(409, "It has entries or is linked to a payment mode, so it can't be deleted. Turn it off instead.");
    const tx = new Tx(c.env.DB).bump();
    const del = tx.add(`DELETE FROM accounts WHERE id = ?1 AND NOT (${ACCOUNT_USED})`, accId);
    tx.add(
      `INSERT INTO tombstones (id, tbl, row_id, ver) SELECT ?2, 'accounts', ?1, ${VER} WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE id = ?1)
       ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
      accId, `accounts:${accId}`,
    );
    tx.audit(actorOf(c), "account.delete", accId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(409, "It has entries now, so it can't be deleted. Turn it off instead.");
    return { ok: true };
  },
};

/* ---------- money categories ---------- */

async function categoryNameFree(c: ActionCtx, kind: string, name: string, exceptId: string): Promise<void> {
  const dup = await c.env.DB.prepare("SELECT id FROM money_categories WHERE kind = ?1 AND name = ?2 COLLATE NOCASE AND id <> ?3")
    .bind(kind, name, exceptId)
    .first();
  if (dup) throw new ApiError(409, `${name} is already there`);
}

async function ownCategory(c: ActionCtx, catId: string): Promise<{ kind: string }> {
  const row = await c.env.DB.prepare("SELECT kind, system FROM money_categories WHERE id = ?1").bind(catId).first<{ kind: string; system: number }>();
  if (!row) throw new ApiError(404, "This category was deleted.");
  if (row.system) throw new ApiError(400, "This category is set by the system.");
  return row;
}

const addCategory: Action = {
  roles: BOOKS,
  async run(c, input) {
    const kind = oneOf(input.kind, "Type", ["income", "expense"] as const);
    const name = str(input.name, "Name", 2, 30);
    await categoryNameFree(c, kind, name, "");
    const newId = crypto.randomUUID();
    const tx = new Tx(c.env.DB).bump();
    tx.add(`INSERT INTO money_categories (id, kind, name, system, ver) VALUES (?1, ?2, ?3, 0, ${VER})`, newId, kind, name);
    tx.audit(actorOf(c), "moneyCategory.add", newId, { kind, name }, c.ip);
    await tx.run();
    return { ok: true, id: newId };
  },
};

const renameCategory: Action = {
  roles: BOOKS,
  async run(c, input) {
    const catId = id(input.id, "Category");
    const name = str(input.name, "Name", 2, 30);
    const { kind } = await ownCategory(c, catId);
    await categoryNameFree(c, kind, name, catId);
    const tx = new Tx(c.env.DB).bump();
    const i = tx.add(`UPDATE money_categories SET name = ?1, ver = ${VER} WHERE id = ?2 AND system = 0`, name, catId);
    tx.audit(actorOf(c), "moneyCategory.rename", catId, { name }, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This category was deleted.");
    return { ok: true };
  },
};

const CATEGORY_USED = "EXISTS (SELECT 1 FROM txns WHERE category_id = ?1) OR EXISTS (SELECT 1 FROM recurring WHERE category_id = ?1)";

const deleteCategory: Action = {
  roles: BOOKS,
  async run(c, input) {
    const catId = id(input.id, "Category");
    await ownCategory(c, catId);
    const used = await c.env.DB.prepare(`SELECT ${CATEGORY_USED} AS used`).bind(catId).first<{ used: number }>();
    if (used?.used) throw new ApiError(409, "In use, so it can't be deleted");
    const tx = new Tx(c.env.DB).bump();
    const del = tx.add(`DELETE FROM money_categories WHERE id = ?1 AND system = 0 AND NOT (${CATEGORY_USED})`, catId);
    // Its budget goes with it, and both get tombstones only if the category is really gone.
    const gone = "NOT EXISTS (SELECT 1 FROM money_categories WHERE id = ?1)";
    tx.add(`DELETE FROM budgets WHERE id = ?1 AND ${gone}`, catId);
    for (const tbl of ["money_categories", "budgets"]) {
      tx.add(
        `INSERT INTO tombstones (id, tbl, row_id, ver) SELECT ?2, ?3, ?1, ${VER} WHERE ${gone} ON CONFLICT(id) DO UPDATE SET ver = excluded.ver`,
        catId, `${tbl}:${catId}`, tbl,
      );
    }
    tx.audit(actorOf(c), "moneyCategory.delete", catId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(409, "In use now, so it can't be deleted");
    return { ok: true };
  },
};

/* ---------- budgets ---------- */

async function budgetId(c: ActionCtx, v: unknown): Promise<string> {
  const bid = id(v, "Budget");
  if (bid === "total") return bid;
  const row = await c.env.DB.prepare("SELECT kind FROM money_categories WHERE id = ?1").bind(bid).first<{ kind: string }>();
  if (!row || row.kind !== "expense") throw new ApiError(400, "Pick an expense category.");
  return bid;
}

const setBudget: Action = {
  roles: BOOKS,
  async run(c, input) {
    const bid = await budgetId(c, input.id);
    const amount = int(input.amount, "Amount", 1, 1_000_000_000);
    const tx = new Tx(c.env.DB).bump();
    tx.add(`INSERT INTO budgets (id, amount, ver) VALUES (?1, ?2, ${VER}) ON CONFLICT(id) DO UPDATE SET amount = excluded.amount, ver = excluded.ver`, bid, amount);
    tx.audit(actorOf(c), "budget.set", bid, { amount }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const deleteBudget: Action = {
  roles: BOOKS,
  async run(c, input) {
    const bid = id(input.id, "Budget");
    const tx = new Tx(c.env.DB).bump();
    tx.add("DELETE FROM budgets WHERE id = ?1", bid);
    tx.tomb("budgets", bid);
    tx.audit(actorOf(c), "budget.delete", bid, undefined, c.ip);
    await tx.run();
    return { ok: true };
  },
};

/* ---------- repeating entries ---------- */

interface RecurringRow {
  id: string;
  kind: TxnKind;
  amount: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  note: string;
  repeat: Repeat;
  nextAt: number;
  anchorDay: number;
  endAt: number | null;
  by: string;
}

const POST = `INSERT OR IGNORE INTO txns (id, at, kind, amount, account_id, to_account_id, category_id, note, source, recurring_id, occurrence, by_line, ver)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'recurring', ?9, ?10, ?11, ${VER})`;

/** Adds the posts for `r` that are due by `now`; returns the statement indexes and where r stands after. */
function addPosts(tx: Tx, r: RecurringRow, now: number) {
  const due = dueDates({ ...r, endAt: r.endAt ?? undefined, active: true }, now);
  const at = due.posts.map((p) =>
    tx.add(
      POST,
      crypto.randomUUID(), p.at, r.kind, r.amount, r.accountId, r.kind === "transfer" ? r.toAccountId : null,
      r.kind === "transfer" ? null : r.categoryId, r.note, r.id, p.occurrence, r.by,
    ),
  );
  return { at, nextAt: due.nextAt, active: due.active };
}

/**
 * Posts due repeating entries: at most `limit` rows, up to 60 dates each, one batch.
 * Used by money.runDue (Money page on open) and the cron. Returns how many entries were posted.
 */
export async function runDue(env: Env, now: number, limit = 20): Promise<number> {
  const due = await env.DB.prepare(
    `SELECT id, kind, amount, account_id AS accountId, to_account_id AS toAccountId, category_id AS categoryId, note, repeat,
            next_at AS nextAt, anchor_day AS anchorDay, end_at AS endAt, by_line AS by
     FROM recurring WHERE active = 1 AND next_at <= ?1 ORDER BY next_at LIMIT ?2`,
  )
    .bind(now, limit)
    .all<RecurringRow>();
  if (!due.results.length) return 0;
  const tx = new Tx(env.DB).bump();
  const posts: number[] = [];
  for (const r of due.results) {
    const p = addPosts(tx, r, now);
    posts.push(...p.at);
    // WHERE next_at = old value: if another run moved it on meanwhile, this one changes nothing.
    tx.add(`UPDATE recurring SET next_at = ?1, active = ?2, ver = ${VER} WHERE id = ?3 AND next_at = ?4`, p.nextAt, p.active ? 1 : 0, r.id, r.nextAt);
  }
  const res = await tx.run();
  return posts.reduce((a, i) => a + (res[i].meta.changes ? 1 : 0), 0);
}

const saveRecurring: Action = {
  roles: BOOKS,
  async run(c, input) {
    const recId = input.id === undefined || input.id === null ? crypto.randomUUID() : uuid(input.id, "Repeating entry");
    const m = moneyFields(input);
    const repeat = oneOf(input.repeat, "Repeat", REPEATS);
    const nextAt = int(input.nextAt, "First date", MIN_AT, MAX_AT);
    const anchorDay = int(input.anchorDay, "Day of month", 1, 31);
    const endAt = input.endAt === undefined || input.endAt === null ? null : int(input.endAt, "End date", nextAt, MAX_AT);
    // Same id again = a retry of the same request.
    if (await c.env.DB.prepare("SELECT 1 AS x FROM recurring WHERE id = ?1").bind(recId).first()) return { ok: true, id: recId, posted: 0 };
    await checkMoneyRefs(c, m);

    const row: RecurringRow = { id: recId, ...m, repeat, nextAt, anchorDay, endAt, by: c.byLine };
    const tx = new Tx(c.env.DB).bump();
    tx.add(
      `INSERT INTO recurring (id, kind, amount, account_id, to_account_id, category_id, note, repeat, next_at, anchor_day, end_at, active, by_line, created_at, ver)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1, ?12, ?13, ${VER})`,
      recId, m.kind, m.amount, m.accountId, m.toAccountId, m.categoryId, m.note, repeat, nextAt, anchorDay, endAt, c.byLine, c.now,
    );
    // The first date may already be due (today or earlier): post those now, in the same batch.
    const p = addPosts(tx, row, c.now);
    if (p.at.length) tx.add(`UPDATE recurring SET next_at = ?1, active = ?2, ver = ${VER} WHERE id = ?3`, p.nextAt, p.active ? 1 : 0, recId);
    tx.audit(actorOf(c), "recurring.save", recId, { ...m, repeat, nextAt, anchorDay, endAt, posted: p.at.length }, c.ip);
    let res;
    try {
      res = await tx.run();
    } catch (e) {
      if (e instanceof ApiError && e.extra?.table === "recurring") return { ok: true, id: recId, posted: 0 };
      throw e;
    }
    return { ok: true, id: recId, posted: p.at.reduce((a, i) => a + (res[i].meta.changes ? 1 : 0), 0) };
  },
};

const toggleRecurring: Action = {
  roles: BOOKS,
  async run(c, input) {
    const recId = id(input.id, "Repeating entry");
    const active = bool(input.active, "On");
    const tx = new Tx(c.env.DB).bump();
    const i = tx.add(`UPDATE recurring SET active = ?1, ver = ${VER} WHERE id = ?2`, active ? 1 : 0, recId);
    tx.audit(actorOf(c), "recurring.toggle", recId, { active }, c.ip);
    const res = await tx.run();
    if (!res[i].meta.changes) throw new ApiError(404, "This repeating entry was deleted.");
    // Resumed: catch up dates that fell due while it was paused.
    const posted = active ? await runDue(c.env, c.now) : 0;
    return { ok: true, posted };
  },
};

const deleteRecurring: Action = {
  roles: BOOKS,
  async run(c, input) {
    const recId = id(input.id, "Repeating entry");
    const tx = new Tx(c.env.DB).bump();
    const del = tx.add("DELETE FROM recurring WHERE id = ?1", recId);
    tx.tomb("recurring", recId);
    tx.audit(actorOf(c), "recurring.delete", recId, undefined, c.ip);
    const res = await tx.run();
    if (!res[del].meta.changes) throw new ApiError(404, "This repeating entry was already deleted.");
    return { ok: true };
  },
};

const runDueAction: Action = {
  roles: BOOKS,
  async run(c) {
    return { ok: true, posted: await runDue(c.env, c.now) };
  },
};

export const moneyActions: Record<string, Action> = {
  "txn.save": saveTxn,
  "txn.delete": deleteTxn,
  "account.save": saveAccount,
  "account.delete": deleteAccount,
  "moneyCategory.add": addCategory,
  "moneyCategory.rename": renameCategory,
  "moneyCategory.delete": deleteCategory,
  "budget.set": setBudget,
  "budget.delete": deleteBudget,
  "recurring.save": saveRecurring,
  "recurring.toggle": toggleRecurring,
  "recurring.delete": deleteRecurring,
  "money.runDue": runDueAction,
};
