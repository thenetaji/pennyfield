import { eq } from "drizzle-orm";
/** @jest-environment node */
import { createTestDb } from "../test-helpers";
import { deleteRate, convert, getRate, listRates, setRate } from "./fx";
import {
  applyLookDefaults,
  DEFAULT_SETTINGS,
  getAllSettings,
  getSetting,
  ICON_BACKGROUNDS,
  ICON_STYLES,
  SETTING_KEYS,
  setSetting,
  SYNC_PROVIDER_IDS,
} from "./settings";
import { categories, settings } from "../schema";
import { HOME_SECTION_IDS } from "@/lib/home/layout";
import { seedDefaults } from "../seed";

describe("settings", () => {
  it("defines a default for every spec key", () => {
    expect(SETTING_KEYS.sort()).toEqual(
      [
        "display_currency",
        "theme",
        "title_aliases",
        "palette",
        "category_colors",
        "accent",
        "haptics",
        "show_decimals",
        "week_start",
        "month_start",
        "default_account_id",
        "lock_enabled",
        "lock_timeout_s",
        "last_kind",
        "last_account_id",
        "onboarding_done",
        "schema_seeded",
        "recent_searches",
        "icon_style",
        "icon_background",
        "home_layout",
        "pockets",
        "hide_amounts",
        "reminder_daily_enabled",
        "reminder_daily_time",
        "reminder_bills",
        "reminder_budgets",
        "reminder_budget_fired",
        "sync_provider",
        "last_backup_at",
        "row_detail",
        "settings_style",
        "hourly_pay",
        "archived_through",
        "reminder_price_fired",
        "look_version",
        "categories_version",
        "last_accounts",
        "tax_rules",
        "tax_year_start_month",
        "cash_need_date",
        "reminder_investments",
        "reminder_balance_check",
        "balance_checked_at",
        "add_favourites",
        "add_favourites_hidden",
        "investments_account_id",
        "funding_main_account_id",
        "funded_accounts",
        "funding_mode",
        "guide_seen",
        "tax_slab_percent",
        "auto_backup_folder",
        "auto_backup_folder_name",
        "auto_backup_at",
        "auto_backup_error",
        "insights_views",
      ].sort(),
    );
  });

  it("round-trips typed values and falls back to defaults", () => {
    const db = createTestDb({ seed: false });
    expect(getSetting(db, "week_start")).toBe(1);
    expect(getSetting(db, "recent_searches")).toEqual([]);
    setSetting(db, "week_start", 7);
    setSetting(db, "recent_searches", ["swiggy", "340"]);
    setSetting(db, "default_account_id", "abc");
    setSetting(db, "week_start", 1);
    expect(getSetting(db, "week_start")).toBe(1);
    expect(getSetting(db, "recent_searches")).toEqual(["swiggy", "340"]);
    expect(getAllSettings(db)).toEqual({
      ...DEFAULT_SETTINGS,
      recent_searches: ["swiggy", "340"],
      default_account_id: "abc",
    });
  });

  it("drops malformed favourite records from restored settings", () => {
    const db = createTestDb({ seed: false });
    const valid = { title: "Coffee", amount: 350, currency: "USD", kind: "expense", categoryId: null, accountId: "cash" };
    db.insert(settings).values({ key: "add_favourites", value: JSON.stringify([null, "bad", { ...valid, amount: -1 }, { ...valid, kind: "transfer" }, valid]) }).run();
    expect(getSetting(db, "add_favourites")).toEqual([valid]);
    db.insert(settings).values({ key: "add_favourites_hidden", value: JSON.stringify([null, 4, "coffee"]) }).run();
    expect(getSetting(db, "add_favourites_hidden")).toEqual(["coffee"]);
  });

  it("survives corrupt stored JSON", () => {
    const db = createTestDb({ seed: false });
    db.insert(settings).values({ key: "theme", value: "{oops" }).run();
    expect(getSetting(db, "theme")).toBe("dark");
  });

  it("repairs a stored Home layout from an older or newer build", () => {
    const db = createTestDb({ seed: false });
    db.insert(settings)
      .values({
        key: "home_layout",
        value: JSON.stringify([
          { id: "recent", visible: false },
          { id: "widgets", visible: true },
        ]),
      })
      .run();
    const layout = getSetting(db, "home_layout");
    // Accounts arrived in a later build and goes on top; the stored order follows.
    expect(layout[0]).toEqual({ id: "accounts", visible: true });
    expect(layout[1]).toEqual({ id: "recent", visible: false });
    expect(layout.map((s) => s.id).sort()).toEqual(
      DEFAULT_SETTINGS.home_layout.map((s) => s.id).sort(),
    );
  });

  it("seeds idempotently without clobbering user changes", () => {
    const db = createTestDb();
    setSetting(db, "theme", "dark");
    seedDefaults(db);
    seedDefaults(db);
    expect(getSetting(db, "theme")).toBe("dark");
    expect(getSetting(db, "schema_seeded")).toBe(true);
    expect(db.select().from(categories).all()).toHaveLength(27);
    expect(db.select().from(settings).all()).toHaveLength(SETTING_KEYS.length);
  });

  it("adds new default categories to an older install once, keeping the user's own", () => {
    const db = createTestDb();
    db.delete(categories).where(eq(categories.name, "Fuel")).run();
    db.update(categories)
      .set({ name: "Petrol" })
      .where(eq(categories.name, "Rent"))
      .run();
    setSetting(db, "categories_version", 0);
    seedDefaults(db);
    const names = db
      .select()
      .from(categories)
      .all()
      .map((c) => c.name);
    expect(names).toContain("Fuel");
    expect(names).toContain("Rent");
    expect(names).toContain("Petrol");
    expect(names.filter((n) => n === "Groceries")).toHaveLength(1);
    db.delete(categories).where(eq(categories.name, "Fuel")).run();
    seedDefaults(db);
    expect(
      db
        .select()
        .from(categories)
        .all()
        .map((c) => c.name),
    ).not.toContain("Fuel");
  });
});

describe("fx", () => {
  it("stores rates, upserts, converts for display and handles the inverse", () => {
    const db = createTestDb();
    expect(getRate(db, "USD", "INR")).toBeNull();
    setRate(db, "USD", "INR", 83.2, 1);
    setRate(db, "USD", "INR", 84, 2);
    expect(listRates(db)).toEqual([
      { base: "USD", quote: "INR", rate: 84, updatedAt: 2 },
    ]);
    expect(convert(db, 1000, "USD", "INR")).toBe(84000);
    expect(getRate(db, "INR", "USD")).toBeCloseTo(1 / 84, 10);
    expect(convert(db, 8400, "INR", "USD")).toBe(100);
    expect(convert(db, 500, "EUR", "INR")).toBe(500);
    expect(convert(db, 500, "INR", "INR")).toBe(500);
    deleteRate(db, "USD", "INR");
    expect(getRate(db, "USD", "INR")).toBeNull();
  });

  it("rejects non-positive rates", () => {
    const db = createTestDb();
    expect(() => setRate(db, "USD", "INR", 0)).toThrow(RangeError);
    expect(() => setRate(db, "USD", "INR", Number.NaN)).toThrow(RangeError);
  });
});

describe("feature settings", () => {
  it("have typed defaults", () => {
    const db = createTestDb();
    expect(getAllSettings(db)).toMatchObject({
      icon_style: "phosphor-fill",
      icon_background: "mono",
      hide_amounts: false,
      reminder_daily_enabled: false,
      reminder_daily_time: "21:00",
      reminder_bills: true,
      reminder_budgets: true,
      reminder_investments: true,
      sync_provider: "none",
      last_backup_at: null,
    });
  });

  it("round-trips each enum value and null timestamps", () => {
    const db = createTestDb();
    for (const style of ICON_STYLES) {
      setSetting(db, "icon_style", style);
      expect(getSetting(db, "icon_style")).toBe(style);
    }
    for (const background of ICON_BACKGROUNDS) {
      setSetting(db, "icon_background", background);
      expect(getSetting(db, "icon_background")).toBe(background);
    }
    for (const provider of SYNC_PROVIDER_IDS) {
      setSetting(db, "sync_provider", provider);
      expect(getSetting(db, "sync_provider")).toBe(provider);
    }
    setSetting(db, "last_backup_at", 1_700_000_000_000);
    expect(getSetting(db, "last_backup_at")).toBe(1_700_000_000_000);
    setSetting(db, "last_backup_at", null);
    expect(getSetting(db, "last_backup_at")).toBeNull();
    setSetting(db, "reminder_daily_time", "07:30");
    expect(getSetting(db, "reminder_daily_time")).toBe("07:30");
  });

  it("moves themes and icon looks that were removed to the current defaults", () => {
    const db = createTestDb({ seed: false });
    db.insert(settings)
      .values([
        { key: "accent", value: '"titanium"' },
        { key: "palette", value: '"paper"' },
        { key: "icon_style", value: '"solar"' },
        { key: "icon_background", value: '"graphite-accent"' },
      ])
      .run();
    expect(getSetting(db, "accent")).toBe("ivory");
    expect(getSetting(db, "palette")).toBe("system");
    expect(getSetting(db, "icon_style")).toBe("phosphor-fill");
    expect(getSetting(db, "icon_background")).toBe("mono");
  });

  it("falls back to the default for stored values that are no longer valid", () => {
    const db = createTestDb({ seed: false });
    db.insert(settings)
      .values([
        { key: "icon_style", value: '"retro"' },
        { key: "icon_background", value: "42" },
        { key: "sync_provider", value: '"dropbox"' },
        { key: "reminder_daily_time", value: '"25:99"' },
      ])
      .run();
    expect(getSetting(db, "icon_style")).toBe("phosphor-fill");
    expect(getSetting(db, "icon_background")).toBe("mono");
    expect(getSetting(db, "sync_provider")).toBe("none");
    expect(getSetting(db, "reminder_daily_time")).toBe("21:00");
  });
});

describe("applyLookDefaults", () => {
  it("moves coloured tiles from before the redesign to Mono, once", () => {
    const db = createTestDb({ seed: false });
    setSetting(db, "accent", "ivory");
    setSetting(db, "icon_background", "solid");
    setSetting(db, "category_colors", "mono");
    applyLookDefaults(db);
    expect(getSetting(db, "accent")).toBe("ivory");
    expect(getSetting(db, "icon_background")).toBe("mono");
    expect(getSetting(db, "category_colors")).toBe("mono");
    setSetting(db, "icon_background", "solid");
    applyLookDefaults(db);
    expect(getSetting(db, "icon_background")).toBe("solid");
  });

  it("moves an untouched full Home to the short one and coloured tiles to Mono, once", () => {
    const db = createTestDb({ seed: false });
    const full = HOME_SECTION_IDS.map((id) => ({ id, visible: true }));
    setSetting(db, "look_version", 3);
    setSetting(db, "icon_background", "solid");
    setSetting(db, "home_layout", full);
    applyLookDefaults(db);
    expect(getSetting(db, "home_layout")).toEqual(DEFAULT_SETTINGS.home_layout);
    expect(getSetting(db, "icon_background")).toBe("mono");
    setSetting(db, "home_layout", full);
    applyLookDefaults(db);
    expect(getSetting(db, "home_layout")).toEqual(full);
  });
});
