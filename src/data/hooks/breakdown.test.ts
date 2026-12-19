/** @jest-environment node */
import { createCategory } from "@/db/repos/categories";
import { createTag, createTagGroup } from "@/db/repos/tags";
import { createTransaction } from "@/db/repos/transactions";
import { at, categoryId, createTestDb, makeAccounts } from "@/db/test-helpers";
import { periodFor } from "@pennyfield/dates";

import { readBreakdown } from "./breakdown";

const october = periodFor("month", "2026-10-15");

/** Made-up entries: a business tool, groceries for two people, and a personal entry marked business. */
function setup() {
  const db = createTestDb();
  const { cash } = makeAccounts(db);
  const tools = createCategory(db, {
    name: "Tools",
    kind: "expense",
    icon: "hammer",
    color: "blue",
    groupName: "Work costs",
    isBusiness: true,
  });
  const groceries = categoryId(db, "Groceries");
  const who = createTagGroup(db, { name: "Who" });
  const me = createTag(db, { name: "Me", color: "blue", groupId: who.id });
  const home = createTag(db, { name: "Home", color: "green", groupId: who.id });
  const add = (
    amount: number,
    categoryIdValue: string,
    tagIds: string[] = [],
    side: "business" | "personal" | null = null,
  ) =>
    createTransaction(db, {
      kind: "expense",
      title: "Shop",
      amount,
      accountId: cash.id,
      categoryId: categoryIdValue,
      occurredAt: at("2026-10-05"),
      tagIds,
      side,
    });
  add(5000, tools.id);
  add(3000, groceries, [me.id]);
  add(1000, groceries, [home.id]);
  add(2000, groceries, [], "business");
  return { db, who, me, home, groceries };
}

describe("readBreakdown", () => {
  it("puts an entry marked business under Business even in a personal category", () => {
    const { db } = setup();
    const out = readBreakdown(db, october, "expense", "side");
    const amounts = Object.fromEntries(
      out.slices.map((s) => [s.name, s.amount]),
    );
    expect(amounts).toEqual({ Business: 7000, Personal: 4000 });
    const business = out.slices.find((s) => s.name === "Business");
    expect(
      business?.children.map((c) => c.amount).sort((a, b) => a - b),
    ).toEqual([2000, 5000]);
  });

  it("breaks down by a tag group, counting each entry once, with a none bucket", () => {
    const { db, who } = setup();
    const out = readBreakdown(db, october, "expense", `tg:${who.id}`);
    expect(out.overlaps).toBe(false);
    expect(out.slices.map((s) => [s.name, s.amount])).toEqual([
      ["No Who", 7000],
      ["Me", 3000],
      ["Home", 1000],
    ]);
    expect(out.slices.reduce((sum, s) => sum + s.amount, 0)).toBe(out.total);
  });

  it("drills into a path and splits each row by a second dimension", () => {
    const { db, who } = setup();
    const out = readBreakdown(db, october, "expense", "category", undefined, {
      path: [{ by: "side", key: "s:Personal" }],
      splitBy: `tg:${who.id}`,
    });
    expect(out.total).toBe(4000);
    expect(out.slices).toHaveLength(1);
    const groceriesRow = out.slices[0]!;
    expect(groceriesRow.amount).toBe(4000);
    expect(
      groceriesRow.parts.map((p) => [p.name, p.amount, p.percent]),
    ).toEqual([
      ["Me", 3000, 75],
      ["Home", 1000, 25],
    ]);
  });
});
