import { addDays, toDateKey, type DateKey } from "@pennyfield/dates";
import { archiveCutoff, fyStartMonth } from "@/lib/archive";
import { getSetting } from "./settings";
import {
  and,
  between,
  eq,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { FlatLine, InsightsScope } from "@/lib/insights";
import {
  categories,
  transactionSplits,
  transactionTags,
  transactions,
} from "../schema";
import type { Db } from "../types";

/** Narrows a range past the archive unless it lies wholly inside it (looking back at an archived year still works). */
export function clampToArchive(
  range: { from: string; to: string },
  archivedThrough: string | null,
): { from: string; to: string } {
  if (!archivedThrough || range.to <= archivedThrough) return range;
  if (range.from > archivedThrough) return range;
  return { from: addDays(archivedThrough, 1), to: range.to };
}

/** The last archived day today, from the Archive setting. */
export function archiveCutoffFor(db: Db, today: DateKey = toDateKey(Date.now())): DateKey | null {
  const start = fyStartMonth({
    tax_rules: getSetting(db, "tax_rules"),
    display_currency: getSetting(db, "display_currency"),
    tax_year_start_month: getSetting(db, "tax_year_start_month"),
  });
  return archiveCutoff(getSetting(db, "archived_through"), today, start);
}

/**
 * Attributable amounts for a date range: plain income/expense rows by their
 * category plus one line per split, never split parents and never transfers.
 */
export function spendLines(
  db: Db,
  range: { from: string; to: string },
  scope?: InsightsScope,
): FlatLine[] {
  range = clampToArchive(range, archiveCutoffFor(db));
  const kinds = ["expense", "income"] as const;
  const plain = db
    .select({
      dateKey: transactions.dateKey,
      kind: transactions.kind,
      categoryId: transactions.categoryId,
      amount: transactions.amount,
      currency: transactions.currency,
    })
    .from(transactions)
    .where(
      and(
        between(transactions.dateKey, range.from, range.to),
        inArray(transactions.kind, [...kinds]),
        eq(transactions.isSplit, false),
        ...scopeConditions(scope, transactions.categoryId),
      ),
    )
    .all();
  const split = db
    .select({
      dateKey: transactions.dateKey,
      kind: transactions.kind,
      categoryId: transactionSplits.categoryId,
      amount: transactionSplits.amount,
      currency: transactions.currency,
    })
    .from(transactionSplits)
    .innerJoin(
      transactions,
      eq(transactionSplits.transactionId, transactions.id),
    )
    .where(
      and(
        between(transactions.dateKey, range.from, range.to),
        inArray(transactions.kind, [...kinds]),
        ...scopeConditions(scope, transactionSplits.categoryId),
      ),
    )
    .all();
  const lines: FlatLine[] = [];
  for (const row of [...plain, ...split]) {
    // Defensive: only plain spend kinds are attributable; transfers and lending never count.
    if (row.kind !== "expense" && row.kind !== "income") continue;
    lines.push({
      dateKey: row.dateKey,
      kind: row.kind,
      categoryId: row.categoryId,
      amount: row.amount,
      currency: row.currency,
    });
  }
  return lines;
}

/** 'business' or 'personal' for a row: the entry's override, else its line's category. */
export function sideOf(categoryColumn: AnySQLiteColumn): SQL<string> {
  return sql<string>`coalesce(${transactions.side}, case when (select ${categories.isBusiness} from ${categories} where ${categories.id} = ${categoryColumn}) = 1 then 'business' else 'personal' end)`;
}

/** Extra WHERE terms on `transactions` for an Insights scope (account, tag, side). */
export function scopeConditions(
  scope: InsightsScope | undefined,
  categoryColumn: AnySQLiteColumn = transactions.categoryId,
): SQL[] {
  const out: SQL[] = [];
  if (scope?.side) out.push(sql`${sideOf(categoryColumn)} = ${scope.side}`);
  if (scope?.accountId) out.push(eq(transactions.accountId, scope.accountId));
  if (scope?.tagId)
    out.push(
      sql`exists (select 1 from ${transactionTags} where ${transactionTags.transactionId} = ${transactions.id} and ${transactionTags.tagId} = ${scope.tagId})`,
    );
  return out;
}

/** Tag ids per transaction for transactions dated in `range`. */
export function tagLinks(
  db: Db,
  range: { from: string; to: string },
): Map<string, string[]> {
  const rows = db
    .select({
      transactionId: transactionTags.transactionId,
      tagId: transactionTags.tagId,
    })
    .from(transactionTags)
    .innerJoin(transactions, eq(transactionTags.transactionId, transactions.id))
    .where(between(transactions.dateKey, range.from, range.to))
    .all();
  const out = new Map<string, string[]>();
  for (const row of rows) {
    const list = out.get(row.transactionId);
    if (list) list.push(row.tagId);
    else out.set(row.transactionId, [row.tagId]);
  }
  return out;
}
