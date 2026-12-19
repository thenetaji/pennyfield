import { and, asc, between, eq, inArray, sql } from "drizzle-orm";
import { convertWithRates } from "@pennyfield/money";
import { ValidationError } from "../errors";
import { newId } from "@pennyfield/data";
import {
  tagGroups,
  tags,
  transactionTags,
  transactions,
  type TagGroupRow,
  type TagRow,
} from "../schema";
import type { Db } from "../types";
import { getRateLookup } from "./fx";
import { getSetting } from "./settings";

export interface TagInput {
  name: string;
  /** A category palette key, e.g. 'blue'. */
  color: string;
  /** Tag group to file the tag under; omitted or null is a free tag. */
  groupId?: string | null;
}

export type TagPatch = Partial<TagInput>;

export type TagRef = Pick<TagRow, "id" | "name" | "color">;

const normName = (name: string) => name.trim().replace(/\s+/g, " ");

function assertName(db: Db, name: string, excludingId?: string): string {
  const clean = normName(name);
  if (clean === "")
    throw new ValidationError("invalid_input", "tag name is required");
  const clash = db
    .select({ id: tags.id })
    .from(tags)
    .where(sql`lower(${tags.name}) = ${clean.toLowerCase()}`)
    .all()
    .some((row) => row.id !== excludingId);
  if (clash) throw new ValidationError("duplicate_name");
  return clean;
}

export function getTag(db: Db, id: string): TagRow | undefined {
  return db.select().from(tags).where(eq(tags.id, id)).get();
}

export function getTagByName(db: Db, name: string): TagRow | undefined {
  return db
    .select()
    .from(tags)
    .where(sql`lower(${tags.name}) = ${normName(name).toLowerCase()}`)
    .get();
}

/** Alphabetical (case-insensitive). */
export function listTags(db: Db): TagRow[] {
  return db
    .select()
    .from(tags)
    .orderBy(sql`lower(${tags.name}) asc`, asc(tags.createdAt))
    .all();
}

export function createTag(db: Db, input: TagInput, now = Date.now()): TagRow {
  const name = assertName(db, input.name);
  const groupId = input.groupId ?? null;
  if (groupId !== null) assertGroup(db, groupId);
  const row: TagRow = {
    id: newId(),
    name,
    color: input.color,
    groupId,
    createdAt: now,
  };
  db.insert(tags).values(row).run();
  return row;
}

export function updateTag(db: Db, id: string, patch: TagPatch): void {
  const current = getTag(db, id);
  if (!current) throw new ValidationError("tag_not_found");
  const name =
    patch.name === undefined ? undefined : assertName(db, patch.name, id);
  if (patch.groupId != null) assertGroup(db, patch.groupId);
  const moves = patch.groupId !== undefined && patch.groupId !== current.groupId;
  if (name === undefined && patch.color === undefined && !moves) return;
  db.transaction((tx) => {
    tx.update(tags)
      .set({
        ...(name !== undefined && { name }),
        ...(patch.color !== undefined && { color: patch.color }),
        ...(moves && { groupId: patch.groupId ?? null }),
      })
      .where(eq(tags.id, id))
      .run();
    // A tag that leaves its group can no longer be that group's default.
    if (moves && current.groupId !== null)
      tx.update(tagGroups)
        .set({ defaultTagId: null })
        .where(
          and(
            eq(tagGroups.id, current.groupId),
            eq(tagGroups.defaultTagId, id),
          ),
        )
        .run();
  });
}

/** Deleting a tag only removes it from transactions; the transactions stay. */
export function deleteTag(db: Db, id: string): void {
  db.transaction((tx) => {
    tx.update(tagGroups)
      .set({ defaultTagId: null })
      .where(eq(tagGroups.defaultTagId, id))
      .run();
    tx.delete(tags).where(eq(tags.id, id)).run();
  });
}

export interface TagGroupInput {
  name: string;
  /** One tag per entry (default) or several. */
  exclusive?: boolean;
  /** A tag already in the group that new entries start with. */
  defaultTagId?: string | null;
}

export type TagGroupPatch = Partial<TagGroupInput>;

function assertGroup(db: Db, id: string): TagGroupRow {
  const group = getTagGroup(db, id);
  if (!group) throw new ValidationError("tag_group_not_found");
  return group;
}

function assertGroupName(db: Db, name: string, excludingId?: string): string {
  const clean = normName(name);
  if (clean === "")
    throw new ValidationError("invalid_input", "group name is required");
  const clash = db
    .select({ id: tagGroups.id })
    .from(tagGroups)
    .where(sql`lower(${tagGroups.name}) = ${clean.toLowerCase()}`)
    .all()
    .some((row) => row.id !== excludingId);
  if (clash) throw new ValidationError("duplicate_name");
  return clean;
}

/** The default must be a tag in the same group. */
function assertDefault(db: Db, groupId: string, tagId: string): void {
  const tag = getTag(db, tagId);
  if (!tag) throw new ValidationError("tag_not_found");
  if (tag.groupId !== groupId)
    throw new ValidationError("invalid_input", "default tag is not in the group");
}

export function getTagGroup(db: Db, id: string): TagGroupRow | undefined {
  return db.select().from(tagGroups).where(eq(tagGroups.id, id)).get();
}

/** In the user's order, then by name. */
export function listTagGroups(db: Db): TagGroupRow[] {
  return db
    .select()
    .from(tagGroups)
    .orderBy(asc(tagGroups.sortOrder), sql`lower(${tagGroups.name}) asc`)
    .all();
}

export function createTagGroup(
  db: Db,
  input: TagGroupInput,
  now = Date.now(),
): TagGroupRow {
  const name = assertGroupName(db, input.name);
  const last = db
    .select({ max: sql<number | null>`max(${tagGroups.sortOrder})` })
    .from(tagGroups)
    .get();
  // A new group has no tags yet, so it cannot have a default.
  const row: TagGroupRow = {
    id: newId(),
    name,
    exclusive: input.exclusive ?? true,
    defaultTagId: null,
    sortOrder: (last?.max ?? -1) + 1,
    createdAt: now,
  };
  db.insert(tagGroups).values(row).run();
  return row;
}

export function updateTagGroup(
  db: Db,
  id: string,
  patch: TagGroupPatch,
): void {
  assertGroup(db, id);
  const name =
    patch.name === undefined ? undefined : assertGroupName(db, patch.name, id);
  if (patch.defaultTagId != null) assertDefault(db, id, patch.defaultTagId);
  if (
    name === undefined &&
    patch.exclusive === undefined &&
    patch.defaultTagId === undefined
  )
    return;
  db.update(tagGroups)
    .set({
      ...(name !== undefined && { name }),
      ...(patch.exclusive !== undefined && { exclusive: patch.exclusive }),
      ...(patch.defaultTagId !== undefined && {
        defaultTagId: patch.defaultTagId,
      }),
    })
    .where(eq(tagGroups.id, id))
    .run();
}

/** The group goes; its tags stay as free tags, still on their transactions. */
export function deleteTagGroup(db: Db, id: string): void {
  db.transaction((tx) => {
    tx.update(tags).set({ groupId: null }).where(eq(tags.groupId, id)).run();
    tx.delete(tagGroups).where(eq(tagGroups.id, id)).run();
  });
}

/** Tag ids a new entry starts with: each group's default, in group order. */
export function defaultTagIds(db: Db): string[] {
  return listTagGroups(db)
    .map((g) => g.defaultTagId)
    .filter((id): id is string => id !== null);
}

/** Finds a tag by name (ignoring case) or creates it. */
export function findOrCreateTag(
  db: Db,
  name: string,
  color: string,
  now = Date.now(),
): TagRow {
  return getTagByName(db, name) ?? createTag(db, { name, color }, now);
}

/** Replaces the transaction's tags with exactly `tagIds` (duplicates ignored). */
export function setTransactionTags(
  db: Db,
  transactionId: string,
  tagIds: readonly string[],
): void {
  db.transaction((tx) => {
    const exists = tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.id, transactionId))
      .get();
    if (!exists) throw new ValidationError("not_found");
    replaceTransactionTags(tx, transactionId, tagIds);
  });
}

/** Used inside transaction writes; the transaction must already exist. */
export function replaceTransactionTags(
  db: Db,
  transactionId: string,
  tagIds: readonly string[],
): void {
  const unique = [...new Set(tagIds)];
  if (unique.length > 0) {
    const found = db
      .select({ id: tags.id })
      .from(tags)
      .where(inArray(tags.id, unique))
      .all();
    if (found.length !== unique.length)
      throw new ValidationError("tag_not_found");
  }
  db.delete(transactionTags)
    .where(eq(transactionTags.transactionId, transactionId))
    .run();
  if (unique.length > 0)
    db.insert(transactionTags)
      .values(unique.map((tagId) => ({ transactionId, tagId })))
      .run();
}

export function tagIdsFor(db: Db, transactionId: string): string[] {
  return db
    .select({ id: transactionTags.tagId })
    .from(transactionTags)
    .where(eq(transactionTags.transactionId, transactionId))
    .all()
    .map((r) => r.id);
}

export interface TagTotal {
  tag: TagRow;
  /** Expense transactions carrying the tag in the period, in the display currency. */
  spent: number;
  /** Income transactions carrying the tag, in the display currency. */
  earned: number;
  /** Spend plus income transactions in the period (lending kinds never count). */
  count: number;
  currency: string;
}

/**
 * Every tag with its totals for the period, biggest spend first (tags with no activity last).
 * Whole transactions count, not split lines; transfers and lending are excluded.
 */
export function listTagsWithTotals(
  db: Db,
  period: { from: string; to: string },
): TagTotal[] {
  const currency = getSetting(db, "display_currency");
  const rates = getRateLookup(db);
  const rows = db
    .select({
      tagId: transactionTags.tagId,
      kind: transactions.kind,
      currency: transactions.currency,
      amount: sql<number>`sum(${transactions.amount})`,
      count: sql<number>`count(*)`,
    })
    .from(transactionTags)
    .innerJoin(transactions, eq(transactions.id, transactionTags.transactionId))
    .where(
      and(
        between(transactions.dateKey, period.from, period.to),
        inArray(transactions.kind, ["expense", "income"]),
      ),
    )
    .groupBy(transactionTags.tagId, transactions.kind, transactions.currency)
    .all();
  const acc = new Map<
    string,
    { spent: number; earned: number; count: number }
  >();
  for (const row of rows) {
    const entry = acc.get(row.tagId) ?? { spent: 0, earned: 0, count: 0 };
    const converted = convertWithRates(
      row.amount,
      row.currency,
      currency,
      rates,
    );
    if (row.kind === "expense") entry.spent += converted;
    else entry.earned += converted;
    entry.count += row.count;
    acc.set(row.tagId, entry);
  }
  return listTags(db)
    .map((tag) => ({
      tag,
      spent: acc.get(tag.id)?.spent ?? 0,
      earned: acc.get(tag.id)?.earned ?? 0,
      count: acc.get(tag.id)?.count ?? 0,
      currency,
    }))
    .sort(
      (a, b) =>
        b.spent - a.spent ||
        b.count - a.count ||
        a.tag.name.localeCompare(b.tag.name),
    );
}
