import { and, desc, eq, inArray, ne } from "drizzle-orm";

import {
  titleMemory,
  transactions,
  transactionTags,
  type CategoryKind,
  type TitleMemoryRow,
} from "../schema";
import type { Db } from "../types";
import { getSetting, setSetting } from "./settings";
import { normalizeTitle } from "./titleMemory";

/** One entry as it was before or after an edit. */
export interface NamedEntry {
  id: string;
  kind: string;
  title: string;
  /** Null for split entries. */
  categoryId: string | null;
  categoryName?: string | null;
  tagIds: readonly string[];
}

/** What an edit changed, ready to repeat on the other entries with the same name. */
export interface SameNameChange {
  id: string;
  kind: CategoryKind;
  oldTitle: string;
  title: string | null;
  category: { from: string; to: string } | null;
  addTags: string[];
  removeTags: string[];
}

export interface SameNameUndo {
  rows: { id: string; title: string; categoryId: string | null }[];
  tags: { id: string; tagIds: string[] }[];
  memory: TitleMemoryRow[];
  memoryNorms: string[];
  aliases: Record<string, string>;
}

/** Names that say nothing about who was paid, so sharing one means nothing. */
const VAGUE = new Set(["", "unknown", "payment", "misc", "other", "transfer"]);
const CHUNK = 400;

const clean = (title: string) => title.trim().replace(/\s+/g, " ");

export function sameNameChange(before: NamedEntry, after: NamedEntry): SameNameChange | null {
  if (before.kind !== after.kind || (before.kind !== "expense" && before.kind !== "income")) return null;
  const norm = normalizeTitle(before.title);
  // An entry saved without a name takes its category's name.
  if (VAGUE.has(norm) || norm === normalizeTitle(before.categoryName ?? "")) return null;
  const next = clean(after.title);
  const title = next && next !== clean(before.title) ? next : null;
  const category =
    before.categoryId && after.categoryId && before.categoryId !== after.categoryId
      ? { from: before.categoryId, to: after.categoryId }
      : null;
  const addTags = after.tagIds.filter((id) => !before.tagIds.includes(id));
  const removeTags = before.tagIds.filter((id) => !after.tagIds.includes(id));
  if (!title && !category && addTags.length + removeTags.length === 0) return null;
  return { id: before.id, kind: before.kind, oldTitle: before.title, title, category, addTags, removeTags };
}

function tagsOf(db: Db, ids: readonly string[]): Map<string, string[]> {
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (let i = 0; i < ids.length; i += CHUNK)
    for (const row of db
      .select()
      .from(transactionTags)
      .where(inArray(transactionTags.transactionId, ids.slice(i, i + CHUNK)))
      .all())
      out.get(row.transactionId)?.push(row.tagId);
  return out;
}

/** The other entries with the old name that this change would alter. A category moves only where it was the same. */
function plan(db: Db, change: SameNameChange) {
  const norm = normalizeTitle(change.oldTitle);
  const rows = db
    .select({ id: transactions.id, title: transactions.title, categoryId: transactions.categoryId })
    .from(transactions)
    .where(and(eq(transactions.kind, change.kind), ne(transactions.id, change.id)))
    .all()
    .filter((row) => normalizeTitle(row.title) === norm);
  const tags = tagsOf(db, rows.map((row) => row.id));
  return rows.flatMap((row) => {
    const had = tags.get(row.id) ?? [];
    const tagIds = [...had.filter((id) => !change.removeTags.includes(id)), ...change.addTags.filter((id) => !had.includes(id))];
    const next = {
      title: change.title ?? row.title,
      categoryId: change.category && row.categoryId === change.category.from ? change.category.to : row.categoryId,
    };
    const tagsChanged = tagIds.length !== had.length || tagIds.some((id) => !had.includes(id));
    if (next.title === row.title && next.categoryId === row.categoryId && !tagsChanged) return [];
    return [{ row, next, had, tagIds, tagsChanged }];
  });
}

export const countSameName = (db: Db, change: SameNameChange): number => plan(db, change).length;

function writeTags(db: Db, id: string, tagIds: readonly string[]): void {
  db.delete(transactionTags).where(eq(transactionTags.transactionId, id)).run();
  if (tagIds.length > 0)
    db.insert(transactionTags).values(tagIds.map((tagId) => ({ transactionId: id, tagId }))).run();
}

/** Bank alerts keep using the old name, so new ones are filled with the chosen name. */
export function rememberName(db: Db, from: string, to: string): void {
  const key = normalizeTitle(from);
  const name = clean(to);
  if (VAGUE.has(key) || !name) return;
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(getSetting(db, "title_aliases")))
    next[k] = normalizeTitle(v) === key ? name : v;
  next[key] = name;
  delete next[normalizeTitle(name)];
  setSetting(db, "title_aliases", next);
}

export function applySameName(db: Db, change: SameNameChange, now = Date.now()): SameNameUndo {
  return db.transaction((tx) => {
    const planned = plan(tx, change);
    const oldNorm = normalizeTitle(change.oldTitle);
    const newNorm = change.title ? normalizeTitle(change.title) : oldNorm;
    const memoryNorms = [...new Set([oldNorm, newNorm])];
    const memory = tx.select().from(titleMemory).where(inArray(titleMemory.titleNorm, memoryNorms)).all();
    const undo: SameNameUndo = {
      rows: planned.map(({ row }) => row),
      tags: planned.filter((p) => p.tagsChanged).map((p) => ({ id: p.row.id, tagIds: p.had })),
      memory,
      memoryNorms,
      aliases: getSetting(tx, "title_aliases"),
    };
    for (const p of planned) {
      tx.update(transactions).set({ ...p.next, updatedAt: now }).where(eq(transactions.id, p.row.id)).run();
      if (p.tagsChanged) writeTags(tx, p.row.id, p.tagIds);
    }
    if (change.title) {
      const old = memory.find((m) => m.titleNorm === oldNorm);
      const current = memory.find((m) => m.titleNorm === newNorm);
      if (newNorm !== oldNorm && old) {
        // Suggest only the new name from now on, ranked by both names' use.
        tx.delete(titleMemory).where(eq(titleMemory.titleNorm, oldNorm)).run();
        if (current)
          tx.update(titleMemory).set({ useCount: current.useCount + old.useCount }).where(eq(titleMemory.titleNorm, newNorm)).run();
      }
      if (newNorm !== oldNorm) rememberName(tx, change.oldTitle, change.title);
    }
    return undo;
  });
}

export function undoSameName(db: Db, undo: SameNameUndo, now = Date.now()): void {
  db.transaction((tx) => {
    for (const { id, title, categoryId } of undo.rows)
      tx.update(transactions).set({ title, categoryId, updatedAt: now }).where(eq(transactions.id, id)).run();
    const alive = new Set(tx.select({ id: transactions.id }).from(transactions).all().map((r) => r.id));
    for (const { id, tagIds } of undo.tags) if (alive.has(id)) writeTags(tx, id, tagIds);
    tx.delete(titleMemory).where(inArray(titleMemory.titleNorm, undo.memoryNorms)).run();
    if (undo.memory.length > 0) tx.insert(titleMemory).values(undo.memory).run();
    setSetting(tx, "title_aliases", undo.aliases);
  });
}

export interface KnownName {
  categoryId: string | null;
  tagIds: string[];
}

/** What an exact name was filed under last time, and the tags its last two entries share. */
export function knownName(db: Db, title: string, kind: CategoryKind): KnownName | null {
  const row = db.select().from(titleMemory).where(eq(titleMemory.titleNorm, normalizeTitle(title))).get();
  if (!row || row.kind !== kind) return null;
  const last = db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.kind, kind), eq(transactions.title, row.title)))
    .orderBy(desc(transactions.occurredAt))
    .limit(2)
    .all()
    .map((r) => r.id);
  const tags = tagsOf(db, last);
  const [first = [], second] = last.map((id) => tags.get(id) ?? []);
  return { categoryId: row.categoryId, tagIds: second ? first.filter((id) => second.includes(id)) : first };
}
