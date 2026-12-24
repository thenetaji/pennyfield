/** @jest-environment node */
import { at, categoryId, createTestDb, makeAccounts } from "../test-helpers";
import { applySameName, countSameName, knownName, rememberName, sameNameChange, undoSameName } from "./sameName";
import { getSetting } from "./settings";
import { createTag } from "./tags";
import { suggest } from "./titleMemory";
import { createTransaction, getTransaction, listForPeriod, updateTransaction } from "./transactions";
import type { Db } from "../types";

const setup = () => {
  const db = createTestDb();
  const accountId = Object.values(makeAccounts(db)).map((a) => (typeof a === "string" ? a : (a as { id: string }).id))[0]!;
  const food = categoryId(db, "Food & Drink");
  const groceries = categoryId(db, "Groceries");
  const tag = createTag(db, { name: "Website", color: "blue" } as never).id;
  const add = (title: string, category: string, day: number, tagIds: string[] = []) =>
    createTransaction(db, { kind: "expense", title, amount: 1000 + day, accountId, categoryId: category, occurredAt: at(`2026-01-${String(day).padStart(2, "0")}`), tagIds }).id;
  return { db, accountId, food, groceries, tag, add };
};
const entry = (db: Db, id: string) => {
  const t = getTransaction(db, id)!;
  return { id, kind: t.kind, title: t.title, categoryId: t.categoryId, categoryName: t.category?.name, tagIds: t.tags.map((x) => x.id) };
};
const all = (db: Db) =>
  listForPeriod(db, { from: "2026-01-01", to: "2026-12-31" })
    .map((t) => [t.id, t.title, t.categoryId, t.amount, t.tags.map((x) => x.id)])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

it("repeats a rename, category and tag on the others, and undoes only those", () => {
  const { db, accountId, food, groceries, tag, add } = setup();
  const one = add("Exampleshop.com", groceries, 1);
  const two = add("exampleshop.com ", groceries, 2);
  const three = add("Exampleshop.com", food, 3, [tag]);
  const other = add("Example", groceries, 4);
  const before = entry(db, one);
  updateTransaction(db, one, { kind: "expense", title: "Exampleshop", amount: 1001, accountId, categoryId: food, occurredAt: at("2026-01-01"), tagIds: [tag] });
  const saved = all(db);
  const change = sameNameChange(before, entry(db, one))!;
  expect(countSameName(db, change)).toBe(2);
  const undo = applySameName(db, change);
  for (const id of [two, three])
    expect(entry(db, id)).toMatchObject({ title: "Exampleshop", categoryId: food, tagIds: [tag] });
  expect(entry(db, other)).toMatchObject({ title: "Example", categoryId: groceries, tagIds: [] });
  expect(suggest(db, "exampleshop", "expense").map((r) => r.title)).toEqual(["Exampleshop"]);
  expect(getSetting(db, "title_aliases")).toEqual({ "exampleshop.com": "Exampleshop" });
  undoSameName(db, undo);
  expect(all(db)).toEqual(saved);
  expect(getSetting(db, "title_aliases")).toEqual({});
});

it("leaves a different category alone and offers nothing for empty changes", () => {
  const { db, accountId, food, groceries, add } = setup();
  const one = add("Mart", groceries, 1);
  const kept = add("Mart", categoryId(db, "Transport"), 2);
  const before = entry(db, one);
  expect(sameNameChange(before, before)).toBeNull();
  updateTransaction(db, one, { kind: "expense", title: "Mart", amount: 1001, accountId, categoryId: food, occurredAt: at("2026-01-01") });
  expect(countSameName(db, sameNameChange(before, entry(db, one))!)).toBe(0);
  expect(entry(db, kept).categoryId).toBe(categoryId(db, "Transport"));
});

it("does not link entries named only by their category, or called unknown", () => {
  const base = { id: "a", kind: "expense", categoryId: "c", categoryName: "Food", tagIds: [] };
  expect(sameNameChange({ ...base, title: "Food" }, { ...base, title: "Samosa" })).toBeNull();
  expect(sameNameChange({ ...base, title: "Unknown" }, { ...base, title: "Samosa" })).toBeNull();
});

it("follows a second rename and a rename back", () => {
  const { db } = setup();
  rememberName(db, "teashop ybl", "Teashop");
  rememberName(db, "Teashop", "Teashop chai");
  expect(getSetting(db, "title_aliases")).toEqual({ "teashop ybl": "Teashop chai", teashop: "Teashop chai" });
  rememberName(db, "Teashop chai", "Teashop");
  expect(getSetting(db, "title_aliases")).toEqual({ "teashop ybl": "Teashop", "teashop chai": "Teashop" });
});

it("knows a name's category and the tags its last two entries share", () => {
  const { db, food, tag, add } = setup();
  add("Chai", food, 1);
  add("Chai", food, 2, [tag]);
  expect(knownName(db, " chai", "expense")).toEqual({ categoryId: food, tagIds: [] });
  add("Chai", food, 3, [tag]);
  expect(knownName(db, "chai", "expense")).toEqual({ categoryId: food, tagIds: [tag] });
  expect(knownName(db, "chai", "income")).toBeNull();
  expect(knownName(db, "cha", "expense")).toBeNull();
});
