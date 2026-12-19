import type { SavedView } from "@/lib/insights";
import {
  backTo,
  crumbs,
  drillInto,
  showsView,
  splitOptions,
  viewName,
  type DrillState,
} from "./drill-model";

const groups = [{ id: "g1", name: "Project" }];
const top: DrillState = { by: "side", path: [], splitBy: null };

describe("drillInto", () => {
  it("goes side, group, category and stops at a category", () => {
    const business = drillInto(top, { key: "s:Business", name: "Business" });
    expect(business).toEqual({
      by: "group",
      path: [{ by: "side", key: "s:Business", name: "Business" }],
      splitBy: null,
    });
    const tools = drillInto(business!, { key: "g:Tools", name: "Tools" });
    expect(tools?.by).toBe("category");
    expect(tools?.path).toHaveLength(2);
    expect(drillInto(tools!, { key: "c:hosting", name: "Hosting" })).toBeNull();
    expect(drillInto(business!, { key: "c:loose", name: "Loose" })).toBeNull();
    expect(
      drillInto(
        { by: "merchant", path: [], splitBy: null },
        { key: "m:x", name: "X" },
      ),
    ).toBeNull();
  });

  it("drops a split by the dimension it drills into", () => {
    const next = drillInto(
      { ...top, splitBy: "group" },
      { key: "s:Personal", name: "Personal" },
    );
    expect(next?.splitBy).toBeNull();
    const kept = drillInto(
      { ...top, splitBy: "tg:g1" },
      { key: "s:Personal", name: "Personal" },
    );
    expect(kept?.splitBy).toBe("tg:g1");
  });
});

describe("backTo and crumbs", () => {
  const deep: DrillState = {
    by: "category",
    path: [
      { by: "side", key: "s:Business", name: "Business" },
      { by: "group", key: "g:Tools", name: "Tools" },
    ],
    splitBy: null,
  };
  it("returns to any earlier level", () => {
    expect(backTo(deep, 0)).toEqual({ by: "side", path: [], splitBy: null });
    expect(backTo(deep, 1)).toEqual({
      by: "group",
      path: [deep.path[0]],
      splitBy: null,
    });
    expect(backTo(deep, 2)).toBe(deep);
    expect(crumbs(deep.path)).toEqual(["All", "Business", "Tools"]);
  });
});

describe("splitOptions and viewName", () => {
  it("offers side, account and tag groups, never the shown dimension", () => {
    expect(splitOptions("group", groups)).toEqual(["side", "account", "tg:g1"]);
    expect(splitOptions("side", groups)).toEqual(["account", "tg:g1"]);
  });
  it("names a view from its path and split", () => {
    expect(viewName({ by: "group", path: [], splitBy: null }, groups)).toBe(
      "Group",
    );
    expect(
      viewName(
        {
          by: "category",
          path: [{ by: "side", key: "s:Personal", name: "Personal" }],
          splitBy: "tg:g1",
        },
        groups,
      ),
    ).toBe("Personal · by Project");
  });
});

describe("showsView", () => {
  const saved: SavedView = {
    id: "v",
    name: "Personal",
    by: "group",
    path: [{ by: "side", key: "s:Personal", name: "Personal" }],
    splitBy: null,
    kind: "expense",
    accountId: null,
    tagId: null,
  };
  it("matches only the same path, dimension, split, kind and filters", () => {
    const state: DrillState = { by: "group", path: saved.path, splitBy: null };
    expect(showsView(saved, state, "expense", {})).toBe(true);
    expect(showsView(saved, state, "both", {})).toBe(false);
    expect(
      showsView(saved, { ...state, splitBy: "account" }, "expense", {}),
    ).toBe(false);
    expect(showsView(saved, state, "expense", { accountId: "a1" })).toBe(false);
    expect(showsView(saved, { ...state, path: [] }, "expense", {})).toBe(false);
  });
});
