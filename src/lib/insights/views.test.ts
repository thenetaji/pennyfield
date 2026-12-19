import {
  MAX_SAVED_VIEWS,
  addSavedView,
  normalizeSavedViews,
  removeSavedView,
  viewIsAvailable,
  type SavedView,
} from "./views";

const view = (id: string, extra: Partial<SavedView> = {}): SavedView => ({
  id,
  name: `View ${id}`,
  by: "group",
  path: [],
  splitBy: null,
  kind: "both",
  accountId: null,
  tagId: null,
  ...extra,
});

describe("normalizeSavedViews", () => {
  it("keeps good views and fills safe defaults", () => {
    const out = normalizeSavedViews([
      {
        id: "a",
        name: " Business ",
        by: "category",
        path: [{ by: "side", key: "s:Business" }],
        kind: "odd",
      },
    ]);
    expect(out).toEqual([
      {
        id: "a",
        name: "Business",
        by: "category",
        path: [{ by: "side", key: "s:Business", name: "" }],
        splitBy: null,
        kind: "both",
        accountId: null,
        tagId: null,
      },
    ]);
  });

  it("drops malformed entries, unknown dimensions and repeated ids", () => {
    expect(normalizeSavedViews("nope")).toEqual([]);
    const out = normalizeSavedViews([
      view("a"),
      view("a", { name: "Again" }),
      { id: "b", name: "Bad", by: "planet" },
      { id: "c", name: "", by: "group" },
      {
        id: "d",
        name: "Bad step",
        by: "group",
        path: [{ by: "planet", key: "x" }],
      },
      view("e", { by: "tg:g1", splitBy: "tg:g2" }),
    ]);
    expect(out.map((v) => v.id)).toEqual(["a", "e"]);
    expect(out[1]).toMatchObject({ by: "tg:g1", splitBy: "tg:g2" });
  });

  it("keeps only the newest views past the limit", () => {
    const many = Array.from({ length: MAX_SAVED_VIEWS + 3 }, (_, i) =>
      view(String(i)),
    );
    const out = normalizeSavedViews(many);
    expect(out).toHaveLength(MAX_SAVED_VIEWS);
    expect(out[0]?.id).toBe("3");
  });
});

describe("addSavedView and removeSavedView", () => {
  it("adds at the end, replaces the same id, and removes by id", () => {
    const list = addSavedView(
      [view("a"), view("b")],
      view("a", { name: "New" }),
    );
    expect(list.map((v) => v.id)).toEqual(["b", "a"]);
    expect(removeSavedView(list, "b").map((v) => v.id)).toEqual(["a"]);
  });
});

describe("viewIsAvailable", () => {
  it("hides views whose tag group or tag filter is gone", () => {
    const groups = new Set(["g1"]);
    const tags = new Set(["t1"]);
    expect(viewIsAvailable(view("a"), groups, tags)).toBe(true);
    expect(viewIsAvailable(view("b", { splitBy: "tg:g1" }), groups, tags)).toBe(
      true,
    );
    expect(viewIsAvailable(view("c", { by: "tg:g9" }), groups, tags)).toBe(
      false,
    );
    expect(
      viewIsAvailable(
        view("d", { path: [{ by: "tg:g9", key: "tg:x", name: "X" }] }),
        groups,
        tags,
      ),
    ).toBe(false);
    expect(viewIsAvailable(view("e", { tagId: "t9" }), groups, tags)).toBe(
      false,
    );
  });
});
