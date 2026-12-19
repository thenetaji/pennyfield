import {
  breakdownKeys,
  canOverlap,
  inPath,
  isBreakdownBy,
  nextBreakdown,
  sideName,
  tagGroupBy,
  tagGroupIdOf,
  type BreakdownLookups,
} from "./breakdown";
import type { DetailedLine } from "./extras";

const line = (
  transactionId: string,
  over: Partial<DetailedLine> = {},
): DetailedLine => ({
  dateKey: "2026-10-05",
  amount: 1000,
  kind: "expense",
  categoryId: "food",
  currency: "INR",
  transactionId,
  title: "Corner shop",
  accountId: "a1",
  ...over,
});

// Made-up data: tag group "who" (one per entry) holds me/kids; "project" (several) holds p1/p2; "trip" is free.
const TAGS: Record<string, string[]> = {
  t1: ["me"],
  t2: ["kids", "trip"],
  t3: ["p1", "p2"],
  t4: ["me", "kids"],
  t5: [],
};
const GROUP_OF: Record<string, string> = {
  me: "who",
  kids: "who",
  p1: "project",
  p2: "project",
};
const lookups: BreakdownLookups = {
  groupOf: (id) => (id === "food" ? "Essentials" : null),
  sideOf: (id, override) => sideName(override, id === "software"),
  tagsOf: (id) => TAGS[id] ?? [],
  tagGroupOf: (id) => GROUP_OF[id] ?? null,
  exclusive: (id) => id === "who",
};

describe("tag-group dimensions", () => {
  it("round-trips the group id and recognises valid dimensions", () => {
    expect(tagGroupBy("who")).toBe("tg:who");
    expect(tagGroupIdOf("tg:who")).toBe("who");
    expect(tagGroupIdOf("tg:")).toBeNull();
    expect(tagGroupIdOf("group")).toBeNull();
    expect(isBreakdownBy("merchant")).toBe(true);
    expect(isBreakdownBy("tg:who")).toBe(true);
    expect(isBreakdownBy("planet")).toBe(false);
    expect(isBreakdownBy(3)).toBe(false);
  });

  it("keys a one-per-entry group once per entry, with a none bucket", () => {
    expect(breakdownKeys("tg:who", line("t1"), lookups)).toEqual(["tg:me"]);
    expect(breakdownKeys("tg:who", line("t2"), lookups)).toEqual(["tg:kids"]);
    expect(breakdownKeys("tg:who", line("t5"), lookups)).toEqual(["tg:~who"]);
    // Two tags from a one-per-entry group (tagged before the group existed) still count once.
    expect(breakdownKeys("tg:who", line("t4"), lookups)).toEqual(["tg:kids"]);
  });

  it("keys a several-per-entry group once per tag", () => {
    expect(breakdownKeys("tg:project", line("t3"), lookups)).toEqual([
      "tg:p1",
      "tg:p2",
    ]);
    expect(canOverlap("tg:project", lookups)).toBe(true);
    expect(canOverlap("tg:who", lookups)).toBe(false);
    expect(canOverlap("tag", lookups)).toBe(true);
    expect(canOverlap("group", lookups)).toBe(false);
  });
});

describe("side", () => {
  it("follows the entry's override before the category's flag", () => {
    expect(breakdownKeys("side", line("t1"), lookups)).toEqual(["s:Personal"]);
    expect(
      breakdownKeys("side", line("t1", { categoryId: "software" }), lookups),
    ).toEqual(["s:Business"]);
    expect(
      breakdownKeys("side", line("t1", { side: "business" }), lookups),
    ).toEqual(["s:Business"]);
    expect(
      breakdownKeys(
        "side",
        line("t1", { categoryId: "software", side: "personal" }),
        lookups,
      ),
    ).toEqual(["s:Personal"]);
  });
});

describe("drill-down paths", () => {
  it("keeps lines inside every step", () => {
    const path = [
      { by: "side" as const, key: "s:Personal" },
      { by: "group" as const, key: "g:Essentials" },
    ];
    expect(inPath(line("t1"), path, lookups)).toBe(true);
    expect(inPath(line("t1", { side: "business" }), path, lookups)).toBe(false);
    expect(inPath(line("t1", { categoryId: "rent" }), path, lookups)).toBe(
      false,
    );
    expect(inPath(line("t1"), [], lookups)).toBe(true);
  });

  it("steps down side, group, category, merchant", () => {
    expect(nextBreakdown("side", "s:Business")).toBe("group");
    expect(nextBreakdown("group", "g:Essentials")).toBe("category");
    expect(nextBreakdown("group", "c:rent")).toBe("merchant");
    expect(nextBreakdown("category", "c:food")).toBe("merchant");
    expect(nextBreakdown("merchant", "m:corner shop")).toBeNull();
    expect(nextBreakdown("tg:who", "tg:me")).toBe("category");
    expect(nextBreakdown("account", "a:a1")).toBe("category");
  });
});
