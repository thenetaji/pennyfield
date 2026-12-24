import { eq } from "drizzle-orm";
import { settings } from "../schema";
import type { Db } from "../types";

import {
  ICON_BACKGROUNDS,
  ICON_STYLES,
  type IconBackground,
  type IconStyle,
} from "@pennyfield/icons";
import {
  accentPresets,
  palettes,
  type AccentPresetKey,
  type CategoryMode,
  type PaletteKey,
} from "@pennyfield/theme";
import { normalizePockets, type Pocket } from "./pockets";
import {
  DEFAULT_HOME_LAYOUT,
  isFullHomeLayout,
  normalizeHomeLayout,
  type HomeSectionPref,
} from "@/lib/home/layout";
import type { TaxRulesSetting } from "@/lib/investments/tax";
import { normalizeSavedViews, type SavedView } from "@/lib/insights/views";

export { ICON_BACKGROUNDS, ICON_STYLES };
export type { IconBackground, IconStyle };
export type SyncProviderId = "none" | "icloud" | "gdrive";
/** What a transaction row's second line shows. */
export type RowDetail =
  "memo" | "category" | "category_account" | "category_memo";

export type SettingsStyle = "calm" | "glass" | "list";
export type FundingMode = "full" | "shortfall";
export const SETTINGS_STYLES: readonly SettingsStyle[] = [
  "calm",
  "glass",
  "list",
];

export const ROW_DETAILS: readonly RowDetail[] = [
  "memo",
  "category",
  "category_account",
  "category_memo",
];

export const SYNC_PROVIDER_IDS: readonly SyncProviderId[] = [
  "none",
  "icloud",
  "gdrive",
];

export type LastAccounts = Partial<
  Record<"expense" | "income" | "transfer" | "transfer_to", string>
>;

/** A pinned entry offered as one tap on the Add sheet. */
export interface AddFavourite {
  title: string;
  /** Minor units. */
  amount: number;
  currency: string;
  kind: "expense" | "income";
  categoryId: string | null;
  accountId: string | null;
}

export interface SettingsMap {
  display_currency: string;
  theme: "system" | "light" | "dark";
  /** Accent colour preset. */
  accent: AccentPresetKey;
  /** Surface palette. */
  palette: PaletteKey;
  /** Categories in shades of the theme's hue (default) or in colour. */
  category_colors: CategoryMode;
  haptics: boolean;
  show_decimals: boolean;
  week_start: 1 | 7;
  month_start: number;
  default_account_id: string | null;
  lock_enabled: boolean;
  lock_timeout_s: 0 | 60 | 300;
  last_kind: "expense" | "income" | "transfer";
  last_account_id: string | null;
  onboarding_done: boolean;
  guide_seen: boolean;
  schema_seeded: boolean;
  recent_searches: string[];
  icon_style: IconStyle;
  icon_background: IconBackground;
  /** Order and visibility of the Home sections below the hero. */
  home_layout: HomeSectionPref[];
  /** Accounts refilled by transfers (pocket money). */
  pockets: Pocket[];
  /** Mask amounts on screen (Home, lists) until revealed. */
  hide_amounts: boolean;
  reminder_daily_enabled: boolean;
  /** Local time, 'HH:mm'. */
  reminder_daily_time: string;
  reminder_bills: boolean;
  reminder_budgets: boolean;
  /** Budget alerts already raised, as `budgetId:periodStart:threshold`; managed by the reminder scheduler. */
  reminder_budget_fired: string[];
  /** Price rises already alerted, as `title:date`. */
  reminder_price_fired: string[];
  sync_provider: SyncProviderId;
  /** Epoch ms of the last backup export or sync; null when never. */
  last_backup_at: number | null;
  row_detail: RowDetail;
  /** Which default look has been applied; see `applyLookDefaults`. */
  look_version: number;
  /** Version of the default category list last merged into this install. */
  categories_version: number;
  /** Account last used per entry type, and the last transfer's destination. */
  last_accounts: LastAccounts;
  /** How the Settings pages are drawn. */
  settings_style: SettingsStyle;
  /** Take-home pay per hour in the display currency's minor units, for showing costs as work time; null is off. */
  hourly_pay: number | null;
  /** Archive: "year" or "financial_year" leave earlier years out of totals and roll over on their own; an older fixed date still works. */
  archived_through: string | null;
  /** Which tax rules the Tax year page uses; "auto" picks India for rupees. */
  tax_rules: TaxRulesSetting;
  /** Month (1–12) the tax year starts in, outside India. */
  tax_year_start_month: number;
  /** Date the invested money is needed back; investments maturing later are flagged. */
  cash_need_date: string | null;
  reminder_investments: boolean;
  /** Monthly prompt to match balances with the bank apps. */
  reminder_balance_check: boolean;
  /** Epoch ms of the last balance check; null when never. */
  balance_checked_at: number | null;
  /** Entries pinned to the Add sheet, in order. */
  add_favourites: AddFavourite[];
  /** Keys of automatic suggestions the user dismissed. */
  add_favourites_hidden: string[];
  /** Names bank alerts use, normalised, to the name the user gave them. */
  title_aliases: Record<string, string>;
  /** Account that holds money put into investments; created with the first investment. */
  investments_account_id: string | null;
  /** Main account that tops up the funded accounts; null turns automatic top-ups off. */
  funding_main_account_id: string | null;
  /** Accounts topped up from the main account whenever money leaves them. */
  funded_accounts: string[];
  /** Move the whole payment, or only what the account is short. */
  funding_mode: FundingMode;
  /** Income tax slab in percent, for after-tax returns; null until set. */
  tax_slab_percent: number | null;
  /** Folder the automatic backup writes to; null is off. */
  auto_backup_folder: string | null;
  auto_backup_folder_name: string | null;
  /** Epoch ms of the last automatic backup. */
  auto_backup_at: number | null;
  /** Why the last automatic backup failed; cleared by the next success. */
  auto_backup_error: string | null;
  /** Breakdowns pinned to the top of Insights, oldest first. */
  insights_views: SavedView[];
}

export type SettingKey = keyof SettingsMap;

export const DEFAULT_SETTINGS: Readonly<SettingsMap> = {
  display_currency: "USD",
  theme: "dark",
  accent: "ivory",
  palette: "system",
  haptics: true,
  show_decimals: false,
  week_start: 1,
  month_start: 1,
  default_account_id: null,
  lock_enabled: false,
  lock_timeout_s: 0,
  last_kind: "expense",
  last_account_id: null,
  onboarding_done: false,
  guide_seen: false,
  schema_seeded: false,
  recent_searches: [],
  icon_style: "phosphor-fill",
  icon_background: "mono",
  category_colors: "mono",
  home_layout: DEFAULT_HOME_LAYOUT.map((s) => ({ ...s })),
  pockets: [],
  hide_amounts: false,
  reminder_daily_enabled: false,
  reminder_daily_time: "21:00",
  reminder_bills: true,
  reminder_budgets: true,
  reminder_budget_fired: [],
  reminder_price_fired: [],
  sync_provider: "none",
  last_backup_at: null,
  row_detail: "memo",
  look_version: 0,
  categories_version: 0,
  last_accounts: {},
  settings_style: "calm",
  hourly_pay: null,
  archived_through: null,
  tax_rules: "auto",
  tax_year_start_month: 1,
  cash_need_date: null,
  reminder_investments: true,
  reminder_balance_check: false,
  balance_checked_at: null,
  add_favourites: [],
  add_favourites_hidden: [],
  title_aliases: {},
  investments_account_id: null,
  funding_main_account_id: null,
  funded_accounts: [],
  funding_mode: "full",
  tax_slab_percent: null,
  auto_backup_folder: null,
  auto_backup_folder_name: null,
  auto_backup_at: null,
  auto_backup_error: null,
  insights_views: [],
};

const LOOK_VERSION = 4;
/** The version whose step moved settings off `PREVIOUS_LOOK`; later steps must not repeat it. */
const PREVIOUS_LOOK_VERSION = 3;

/** The defaults each look replaced; a setting still on its old default moves to the new one. Values no longer offered fall back to their defaults when read. */
const PREVIOUS_LOOK: Partial<SettingsMap> = {
  accent: "ivory",
  icon_background: "solid",
  category_colors: "mono",
};

const ENUMS: Partial<Record<SettingKey, readonly unknown[]>> = {
  accent: Object.keys(accentPresets),
  palette: Object.keys(palettes),
  category_colors: ["mono", "colour"],
  icon_style: ICON_STYLES,
  icon_background: ICON_BACKGROUNDS,
  sync_provider: SYNC_PROVIDER_IDS,
  row_detail: ROW_DETAILS,
  settings_style: SETTINGS_STYLES,
  tax_rules: ["auto", "india", "general"],
  tax_year_start_month: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  funding_mode: ["full", "shortfall"],
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[];

function isAddFavourite(value: unknown): value is AddFavourite {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.title === "string" && item.title.trim().length > 0 &&
    typeof item.amount === "number" && Number.isSafeInteger(item.amount) && item.amount > 0 &&
    typeof item.currency === "string" && /^[A-Z]{3}$/.test(item.currency) &&
    (item.kind === "expense" || item.kind === "income") &&
    (item.accountId === null || typeof item.accountId === "string") &&
    (item.categoryId === null || typeof item.categoryId === "string");
}

function decode<K extends SettingKey>(
  key: K,
  raw: string | undefined,
): SettingsMap[K] {
  if (raw === undefined) return DEFAULT_SETTINGS[key];
  try {
    const value = JSON.parse(raw) as SettingsMap[K];
    const allowed = ENUMS[key];
    // A stored value from an older or newer build that is no longer valid falls back to the default.
    if (allowed && !allowed.includes(value)) return DEFAULT_SETTINGS[key];
    if (key === "home_layout")
      return normalizeHomeLayout(value) as SettingsMap[K];
    if (key === "pockets") return normalizePockets(value) as SettingsMap[K];
    if (key === "insights_views")
      return normalizeSavedViews(value) as SettingsMap[K];
    if (
      key === "funded_accounts" &&
      (!Array.isArray(value) || value.some((v) => typeof v !== "string"))
    )
      return DEFAULT_SETTINGS[key];
    if (key === "title_aliases")
      return (typeof value === "object" && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).filter(([, name]) => typeof name === "string"))
        : {}) as SettingsMap[K];
    if (key === "add_favourites_hidden")
      return (Array.isArray(value) ? value.filter((item) => typeof item === "string") : []) as SettingsMap[K];
    if (key === "add_favourites")
      return (Array.isArray(value) ? (value as unknown[]).filter(isAddFavourite) : []) as SettingsMap[K];
    if (
      key === "last_accounts" &&
      (typeof value !== "object" || value === null || Array.isArray(value))
    )
      return DEFAULT_SETTINGS[key];
    if (
      key === "reminder_daily_time" &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))
    )
      return DEFAULT_SETTINGS[key];
    return value;
  } catch {
    return DEFAULT_SETTINGS[key];
  }
}

export function getSetting<K extends SettingKey>(
  db: Db,
  key: K,
): SettingsMap[K] {
  const row = db.select().from(settings).where(eq(settings.key, key)).get();
  return decode(key, row?.value);
}

export function setSetting<K extends SettingKey>(
  db: Db,
  key: K,
  value: SettingsMap[K],
): void {
  const encoded = JSON.stringify(value);
  db.insert(settings)
    .values({ key, value: encoded })
    .onConflictDoUpdate({ target: settings.key, set: { value: encoded } })
    .run();
}

export function getAllSettings(db: Db): SettingsMap {
  const rows = db.select().from(settings).all();
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  const result: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) result[key] = decode(key, raw.get(key));
  return result as unknown as SettingsMap;
}

export function insertMissingDefaults(db: Db): void {
  for (const key of SETTING_KEYS) {
    db.insert(settings)
      .values({ key, value: JSON.stringify(DEFAULT_SETTINGS[key]) })
      .onConflictDoNothing()
      .run();
  }
}

/** Moves installs that never changed their look to the current defaults, once. */
export function applyLookDefaults(db: Db): void {
  const version = getSetting(db, "look_version");
  if (version >= LOOK_VERSION) return;
  if (version < PREVIOUS_LOOK_VERSION)
    for (const [key, old] of Object.entries(PREVIOUS_LOOK) as [
      SettingKey,
      unknown,
    ][])
      if (getSetting(db, key) === old) setSetting(db, key, DEFAULT_SETTINGS[key]);
  if (isFullHomeLayout(getSetting(db, "home_layout")))
    setSetting(db, "home_layout", DEFAULT_SETTINGS.home_layout);
  // Coloured tiles gave way to monochrome ones; the line style keeps its thin glyphs, now in the label colour.
  const background = getSetting(db, "icon_background");
  if (background === "soft" || background === "solid")
    setSetting(db, "icon_background", "mono");
  else if (background === "glyph-only") setSetting(db, "icon_background", "mono-glyph");
  setSetting(db, "look_version", LOOK_VERSION);
}
