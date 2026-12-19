/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

const FOLDER = path.join(__dirname, "..", "..", "drizzle");

/** A copy of the migrations folder that stops before the migration with index `upTo`. */
function foldersBefore(upTo: number): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pennyfield-migrations-"));
  fs.cpSync(FOLDER, dir, { recursive: true });
  const journalPath = path.join(dir, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries: { idx: number }[];
  };
  journal.entries = journal.entries.filter((e) => e.idx < upTo);
  fs.writeFileSync(journalPath, JSON.stringify(journal));
  return dir;
}

describe("tag groups migration", () => {
  it("keeps existing tags and their links, as free tags", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const db = drizzle(sqlite);
    const before = foldersBefore(10);
    migrate(db, { migrationsFolder: before });
    sqlite
      .prepare(
        "insert into tags (id, name, color, created_at) values (?, ?, ?, ?)",
      )
      .run("t1", "Trip", "cyan", 1);
    migrate(db, { migrationsFolder: FOLDER });
    expect(sqlite.prepare("select id, name, group_id from tags").all()).toEqual(
      [{ id: "t1", name: "Trip", group_id: null }],
    );
    sqlite
      .prepare("insert into tag_groups (id, name, created_at) values (?, ?, ?)")
      .run("g1", "Project", 2);
    expect(
      sqlite
        .prepare("select exclusive, default_tag_id, sort_order from tag_groups")
        .get(),
    ).toEqual({
      exclusive: 1,
      default_tag_id: null,
      sort_order: 0,
    });
    // Deleting a group leaves its tags in place, ungrouped.
    sqlite.prepare("update tags set group_id = 'g1'").run();
    sqlite.prepare("delete from tag_groups where id = 'g1'").run();
    expect(sqlite.prepare("select group_id from tags").get()).toEqual({
      group_id: null,
    });
    fs.rmSync(before, { recursive: true, force: true });
  });
});
