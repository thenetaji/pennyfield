import {
  canCreateTag,
  categoryBreakdown,
  defaultTags,
  groupSummary,
  nextTagColor,
  profitSummary,
  tagColorKey,
  tagPillColors,
  tagSections,
  TAG_COLORS,
  toggleTag,
} from "./model";

describe("tag colours", () => {
  it("tints the pill from the palette colour", () => {
    expect(tagPillColors("#64D8A4")).toEqual({
      fg: "#64D8A4",
      bg: "rgba(100,216,164,0.16)",
      ring: "rgba(100,216,164,0.45)",
    });
  });

  it("falls back to gray for unknown keys and picks an unused colour next", () => {
    expect(tagColorKey("teal")).toBe("teal");
    expect(tagColorKey("chartreuse")).toBe("gray");
    expect(nextTagColor([])).toBe(TAG_COLORS[0]);
    expect(nextTagColor([{ color: TAG_COLORS[0]! }])).toBe(TAG_COLORS[1]);
  });
});

describe("create row", () => {
  it("offers to create only a new, non-empty name (case-insensitive)", () => {
    const tags = [{ name: "Goa trip" }];
    expect(canCreateTag("goa TRIP ", tags)).toBe(false);
    expect(canCreateTag("Goa", tags)).toBe(true);
    expect(canCreateTag("   ", tags)).toBe(false);
  });
});

describe("categoryBreakdown", () => {
  const food = { id: "f", name: "Food", color: "orange", icon: "food" };
  const fun = { id: "g", name: "Fun", color: "pink", icon: "party" };
  const identity = (minor: number) => minor;
  it("sums expenses per category, splits included, and ignores other kinds", () => {
    const rows = categoryBreakdown(
      [
        {
          kind: "expense",
          amount: 300,
          currency: "INR",
          category: food,
          splits: [],
        },
        {
          kind: "expense",
          amount: 500,
          currency: "INR",
          category: null,
          splits: [
            { amount: 200, category: food },
            { amount: 300, category: fun },
          ],
        },
        {
          kind: "income",
          amount: 9999,
          currency: "INR",
          category: fun,
          splits: [],
        },
        {
          kind: "lent",
          amount: 9999,
          currency: "INR",
          category: null,
          splits: [],
        },
      ],
      identity,
    );
    expect(rows.map((r) => [r.name, r.amount, r.share])).toEqual([
      ["Food", 500, 1],
      ["Fun", 300, 0.6],
    ]);
  });
});

describe("profitSummary", () => {
  const cat = (name: string) => ({ id: name, name, color: "blue", icon: "x" });
  const row = (
    kind: string,
    amount: number,
    dateKey: string,
    category = "Software",
    currency = "INR",
  ) => ({
    kind,
    amount,
    currency,
    dateKey,
    category: cat(category),
    splits: [],
  });
  const toInr = (minor: number, currency: string) =>
    currency === "USD" ? minor * 85 : minor;

  it("counts an entry titled Income tax as tax whatever its category", () => {
    const s = profitSummary(
      [
        row("income", 10000, "2026-11-01", "Business"),
        { ...row("expense", 4210, "2026-11-10", "Taxes & fees"), title: "Income tax" },
        { ...row("expense", 4128, "2026-11-03", "Taxes & fees"), title: "Cleartax" },
      ],
      toInr,
    );
    expect(s).toMatchObject({ costs: 4128, tax: 4210, afterTax: 10000 - 4128 - 4210 });
  });

  it("keeps income tax out of costs, takes it off after profit and groups by month", () => {
    const s = profitSummary(
      [
        row("income", 100, "2026-10-26", "Business", "USD"),
        row("expense", 2000, "2026-10-10"),
        row("expense", 500, "2026-11-04", "Proxies"),
        row("expense", 1000, "2026-11-07", "Income tax"),
        row("lent", 9999, "2026-11-01", ""),
      ],
      toInr,
    );
    expect(s).toMatchObject({
      revenue: 8500,
      costs: 2500,
      tax: 1000,
      profit: 6000,
      afterTax: 5000,
    });
    expect(s.margin).toBeCloseTo(6000 / 8500);
    expect(s.roi).toBeCloseTo(2.4);
    expect(s.months).toEqual([
      { month: "2026-11", revenue: 0, costs: 500, profit: -500 },
      { month: "2026-10", revenue: 8500, costs: 2000, profit: 6500 },
    ]);
  });

  it("has no margin without revenue and no ROI without costs", () => {
    expect(
      profitSummary([row("expense", 10, "2026-11-01")], toInr).margin,
    ).toBeNull();
    expect(
      profitSummary([row("income", 10, "2026-11-01")], toInr).roi,
    ).toBeNull();
  });
});

describe("tag groups in the picker", () => {
  const groups = [
    { id: "who", name: "Who", exclusive: true, defaultTagId: "me" },
    { id: "proj", name: "Project", exclusive: false, defaultTagId: null },
    { id: "empty", name: "Empty", exclusive: true, defaultTagId: null },
  ];
  const tags = [
    { id: "me", name: "Me", groupId: "who" },
    { id: "kids", name: "Kids", groupId: "who" },
    { id: "p1", name: "P1", groupId: "proj" },
    { id: "p2", name: "P2", groupId: "proj" },
    { id: "trip", name: "Trip", groupId: null },
    { id: "orphan", name: "Orphan", groupId: "gone" },
  ];

  it("sections tags by group, then free tags, skipping empty groups", () => {
    const sections = tagSections(groups, tags);
    expect(sections.map((s) => s.group?.id ?? null)).toEqual(["who", "proj", null]);
    expect(sections[2]?.tags.map((t) => t.id)).toEqual(["trip", "orphan"]);
  });

  it("swaps within a one-per-entry group and adds within a several-per-entry one", () => {
    expect(toggleTag(["me", "trip"], "kids", tags, groups)).toEqual(["trip", "kids"]);
    expect(toggleTag(["p1"], "p2", tags, groups)).toEqual(["p1", "p2"]);
    expect(toggleTag(["me"], "me", tags, groups)).toEqual([]);
    expect(toggleTag([], "trip", tags, groups)).toEqual(["trip"]);
  });

  it("starts new entries with each group's default while it is still in the group", () => {
    expect(defaultTags(groups, tags)).toEqual(["me"]);
    expect(defaultTags(groups, tags.map((t) => (t.id === "me" ? { ...t, groupId: null } : t)))).toEqual([]);
  });

  it("summarises a group", () => {
    expect(groupSummary(groups[0]!, tags)).toBe("One per entry, starts as Me");
    expect(groupSummary(groups[1]!, tags)).toBe("Several per entry");
    expect(groupSummary(groups[2]!, tags)).toBe("One per entry");
  });
});
