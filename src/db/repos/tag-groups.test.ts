/** @jest-environment node */
import { ValidationError } from "../errors";
import { at, categoryId, createTestDb, makeAccounts } from "../test-helpers";
import {
  createTag,
  createTagGroup,
  defaultTagIds,
  deleteTag,
  deleteTagGroup,
  getTag,
  getTagGroup,
  listTagGroups,
  tagIdsFor,
  updateTag,
  updateTagGroup,
} from "./tags";
import { createTransaction } from "./transactions";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ValidationError ? e.code : "other";
  }
  return "none";
};

describe("tag groups", () => {
  it("creates groups in order, one tag per entry by default, with unique names", () => {
    const db = createTestDb();
    const project = createTagGroup(db, { name: "  Project " });
    const vehicle = createTagGroup(db, { name: "Vehicle", exclusive: false });
    expect(project).toMatchObject({
      name: "Project",
      exclusive: true,
      defaultTagId: null,
    });
    expect(listTagGroups(db).map((g) => g.name)).toEqual([
      "Project",
      "Vehicle",
    ]);
    expect(vehicle.sortOrder).toBe(project.sortOrder + 1);
    expect(code(() => createTagGroup(db, { name: "project" }))).toBe(
      "duplicate_name",
    );
    expect(code(() => createTagGroup(db, { name: "  " }))).toBe(
      "invalid_input",
    );
  });

  it("files tags under a group and only accepts a default from inside it", () => {
    const db = createTestDb();
    const project = createTagGroup(db, { name: "Project" });
    const alpha = createTag(db, {
      name: "Alpha",
      color: "blue",
      groupId: project.id,
    });
    const loose = createTag(db, { name: "Loose", color: "red" });
    expect(loose.groupId).toBeNull();
    expect(
      code(() => createTag(db, { name: "X", color: "red", groupId: "ghost" })),
    ).toBe("tag_group_not_found");
    expect(
      code(() => updateTagGroup(db, project.id, { defaultTagId: loose.id })),
    ).toBe("invalid_input");
    updateTagGroup(db, project.id, { defaultTagId: alpha.id });
    expect(defaultTagIds(db)).toEqual([alpha.id]);
  });

  it("clears the default when its tag leaves the group or is deleted", () => {
    const db = createTestDb();
    const project = createTagGroup(db, { name: "Project" });
    const alpha = createTag(db, {
      name: "Alpha",
      color: "blue",
      groupId: project.id,
    });
    const beta = createTag(db, {
      name: "Beta",
      color: "green",
      groupId: project.id,
    });
    updateTagGroup(db, project.id, { defaultTagId: alpha.id });
    updateTag(db, alpha.id, { groupId: null });
    expect(getTagGroup(db, project.id)?.defaultTagId).toBeNull();
    updateTagGroup(db, project.id, { defaultTagId: beta.id });
    deleteTag(db, beta.id);
    expect(getTagGroup(db, project.id)?.defaultTagId).toBeNull();
  });

  it("deleting a group keeps its tags, now free, on their entries", () => {
    const db = createTestDb();
    const { cash } = makeAccounts(db);
    const project = createTagGroup(db, { name: "Project" });
    const alpha = createTag(db, {
      name: "Alpha",
      color: "blue",
      groupId: project.id,
    });
    const tx = createTransaction(db, {
      kind: "expense",
      amount: 1200,
      accountId: cash.id,
      categoryId: categoryId(db, "Food & Drink"),
      occurredAt: at("2026-10-02"),
      tagIds: [alpha.id],
    });
    deleteTagGroup(db, project.id);
    expect(listTagGroups(db)).toEqual([]);
    expect(getTag(db, alpha.id)?.groupId).toBeNull();
    expect(tagIdsFor(db, tx.id)).toEqual([alpha.id]);
  });
});
