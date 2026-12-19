import type { DateKey, Period } from "@pennyfield/dates";
import { convertLine, type ConversionContext } from "./aggregate";
import { normaliseTitle, type DetailedLine } from "./extras";

/** The fixed dimensions Insights can split a period's total by. */
export type BaseBreakdownBy =
  | "category"
  | "group"
  | "side"
  | "tag"
  | "account"
  | "merchant";

/** A user's tag group as a dimension: `tg:<group id>`. */
export type TagGroupBy = `tg:${string}`;

/** What Insights can split a period's total by. */
export type BreakdownBy = BaseBreakdownBy | TagGroupBy;

export const BREAKDOWN_BYS: readonly BaseBreakdownBy[] = [
  "category",
  "group",
  "side",
  "tag",
  "account",
  "merchant",
];

/**
 * Key prefixes; a key is `<prefix>:<id>` and `<prefix>:` alone means "none" (uncategorised, untagged, untitled).
 * A tag group's none bucket is `tg:~<group id>`.
 */
export const KEY = {
  category: "c",
  group: "g",
  side: "s",
  tag: "t",
  account: "a",
  merchant: "m",
  tagGroup: "tg",
} as const;

/** The dimension for one tag group. */
export const tagGroupBy = (groupId: string): TagGroupBy => `tg:${groupId}`;

/** The group id of a tag-group dimension; null for the fixed ones. */
export function tagGroupIdOf(by: string): string | null {
  return by.startsWith("tg:") && by.length > 3 ? by.slice(3) : null;
}

/** Whether `value` is a dimension Insights understands (a fixed one, or a tag group). */
export function isBreakdownBy(value: unknown): value is BreakdownBy {
  return (
    typeof value === "string" &&
    ((BREAKDOWN_BYS as readonly string[]).includes(value) ||
      tagGroupIdOf(value) !== null)
  );
}

export interface BreakdownLookups {
  /** Group name of a category, or null when it stands alone. */
  groupOf: (categoryId: string | null) => string | null;
  /** "Business" or "Personal": the entry's override when it has one, else the category's flag. */
  sideOf: (
    categoryId: string | null,
    override?: "business" | "personal" | null,
  ) => string;
  /** Tag ids on the line's transaction (split lines share their parent's tags). */
  tagsOf: (transactionId: string) => readonly string[];
  /** The tag group a tag is filed under; null for a free tag. */
  tagGroupOf?: (tagId: string) => string | null;
  /** Whether a tag group allows only one tag per entry. */
  exclusive?: (groupId: string) => boolean;
}

/** "Business" or "Personal" from an entry's override, falling back to its category's flag. */
export function sideName(
  override: "business" | "personal" | null | undefined,
  categoryIsBusiness: boolean,
): "Business" | "Personal" {
  if (override === "business") return "Business";
  if (override === "personal") return "Personal";
  return categoryIsBusiness ? "Business" : "Personal";
}

export const categoryKey = (categoryId: string | null): string =>
  `${KEY.category}:${categoryId ?? ""}`;

/**
 * The bucket keys a line counts towards. A line counts once, except under `tag`, where a transaction with
 * two tags counts in both. Categories without a group stand alone in the `group` breakdown, so nothing
 * hides in an anonymous bucket.
 */
export function breakdownKeys(
  by: BreakdownBy,
  line: DetailedLine,
  lookups: BreakdownLookups,
): readonly string[] {
  switch (by) {
    case "category":
      return [categoryKey(line.categoryId)];
    case "group": {
      const group = lookups.groupOf(line.categoryId);
      return [group ? `${KEY.group}:${group}` : categoryKey(line.categoryId)];
    }
    case "side":
      return [`${KEY.side}:${lookups.sideOf(line.categoryId, line.side ?? null)}`];
    case "tag": {
      const tags = lookups.tagsOf(line.transactionId);
      return tags.length === 0
        ? [`${KEY.tag}:`]
        : [...new Set(tags)].map((id) => `${KEY.tag}:${id}`);
    }
    case "account":
      return [`${KEY.account}:${line.accountId}`];
    case "merchant":
      return [`${KEY.merchant}:${normaliseTitle(line.title)}`];
    default: {
      const groupId = tagGroupIdOf(by);
      if (groupId === null) return [];
      const inGroup = [
        ...new Set(
          lookups
            .tagsOf(line.transactionId)
            .filter((id) => lookups.tagGroupOf?.(id) === groupId),
        ),
      ].sort();
      // The none bucket names its group, so it reads "No <group>" and stays apart from other groups' none.
      if (inGroup.length === 0) return [`${KEY.tagGroup}:~${groupId}`];
      // One tag per entry: an entry that still carries two (tagged before the group existed) counts once.
      const exclusive = lookups.exclusive?.(groupId) ?? true;
      return (exclusive ? inGroup.slice(0, 1) : inGroup).map(
        (id) => `${KEY.tagGroup}:${id}`,
      );
    }
  }
}

/** One level of a drill-down: the dimension and the bucket the user tapped in it. */
export interface PathStep {
  by: BreakdownBy;
  key: string;
  /** The bucket's name when it was tapped, for the breadcrumb. */
  name: string;
}

/** Whether a line falls inside every step of a drill-down path. */
export function inPath(
  line: DetailedLine,
  path: readonly Pick<PathStep, "by" | "key">[],
  lookups: BreakdownLookups,
): boolean {
  return path.every((step) =>
    breakdownKeys(step.by, line, lookups).includes(step.key),
  );
}

/**
 * The dimension one level below a tapped bucket; null when the next level is the entries themselves.
 * A category that stands alone in the group breakdown goes straight to its merchants.
 */
export function nextBreakdown(
  by: BreakdownBy,
  key: string,
): BreakdownBy | null {
  if (parseKey(key).prefix === KEY.category) return "merchant";
  switch (by) {
    case "side":
      return "group";
    case "group":
      return "category";
    case "category":
      return "merchant";
    case "merchant":
      return null;
    default:
      return "category";
  }
}

/** Whether a dimension can count one entry in two buckets (free tags, or a tag group that allows several). */
export function canOverlap(by: BreakdownBy, lookups: BreakdownLookups): boolean {
  if (by === "tag") return true;
  const groupId = tagGroupIdOf(by);
  return groupId !== null && !(lookups.exclusive?.(groupId) ?? true);
}

/** Splits a key back into its prefix and id ("" for the none bucket). */
export function parseKey(key: string): { prefix: string; id: string } {
  const at = key.indexOf(":");
  return at < 0
    ? { prefix: key, id: "" }
    : { prefix: key.slice(0, at), id: key.slice(at + 1) };
}

export interface BreakdownTotal {
  key: string;
  amount: number;
  /** Share of the kind's total in the period, 0-100. Under `tag` the shares can add up past 100. */
  percent: number;
  /** Distinct transactions. */
  count: number;
  /** The largest category inside the bucket, for colour and icon fallbacks. */
  categoryId: string | null;
  /** First title seen, as written, for merchant buckets. */
  title: string;
}

/** Totals per bucket for `kind` in `period`, largest first (ties: more transactions, then key). */
export function breakdownTotals(
  lines: readonly DetailedLine[],
  kind: DetailedLine["kind"],
  period: Pick<Period, "from" | "to">,
  ctx: ConversionContext,
  keysOf: (line: DetailedLine) => readonly string[],
): BreakdownTotal[] {
  type Acc = {
    amount: number;
    ids: Set<string>;
    categories: Map<string | null, number>;
    title: string;
  };
  const buckets = new Map<string, Acc>();
  let total = 0;
  for (const line of lines) {
    if (
      line.kind !== kind ||
      line.dateKey < period.from ||
      line.dateKey > period.to
    )
      continue;
    const amount = convertLine(line, ctx);
    total += amount;
    for (const key of keysOf(line)) {
      const acc = buckets.get(key) ?? {
        amount: 0,
        ids: new Set<string>(),
        categories: new Map(),
        title: line.title.trim().replace(/\s+/g, " "),
      };
      acc.amount += amount;
      acc.ids.add(line.transactionId);
      acc.categories.set(
        line.categoryId,
        (acc.categories.get(line.categoryId) ?? 0) + amount,
      );
      buckets.set(key, acc);
    }
  }
  return [...buckets.entries()]
    .map(([key, acc]) => {
      let categoryId: string | null = null;
      let max = -1;
      for (const [id, amount] of acc.categories) {
        if (amount > max) {
          max = amount;
          categoryId = id;
        }
      }
      return {
        key,
        amount: acc.amount,
        percent: total <= 0 ? 0 : Math.round((acc.amount * 100) / total),
        count: acc.ids.size,
        categoryId,
        title: acc.title,
      };
    })
    .sort(
      (a, b) =>
        b.amount - a.amount || b.count - a.count || a.key.localeCompare(b.key),
    );
}

export interface StackMonth {
  /** First day of the month period. */
  key: DateKey;
  /** Amount per stacked bucket, in `keys` order, then Other when `hasOther`. */
  values: number[];
  /** The kind's real total for the month (tags can overlap, so this may be less than the values' sum). */
  total: number;
}

export interface MonthlyStacks {
  /** The largest buckets over the whole range, largest first. */
  keys: string[];
  /** Whether the last value of each month is an Other bucket. */
  hasOther: boolean;
  months: StackMonth[];
}

/** Per-month totals for the `limit` largest buckets across `months`, plus Other for the rest. */
export function monthlyStacks(
  lines: readonly DetailedLine[],
  kind: DetailedLine["kind"],
  months: readonly Pick<Period, "from" | "to">[],
  ctx: ConversionContext,
  keysOf: (line: DetailedLine) => readonly string[],
  limit = 5,
): MonthlyStacks {
  if (months.length === 0) return { keys: [], hasOther: false, months: [] };
  const range = { from: months[0]!.from, to: months[months.length - 1]!.to };
  const ranked = breakdownTotals(lines, kind, range, ctx, keysOf);
  const keys = ranked.slice(0, limit).map((r) => r.key);
  const hasOther = ranked.length > limit;
  const slot = new Map(keys.map((k, i) => [k, i]));
  const width = keys.length + (hasOther ? 1 : 0);
  const out: StackMonth[] = months.map((m) => ({
    key: m.from,
    values: new Array<number>(width).fill(0),
    total: 0,
  }));
  for (const line of lines) {
    if (line.kind !== kind) continue;
    const index = months.findIndex(
      (m) => line.dateKey >= m.from && line.dateKey <= m.to,
    );
    if (index < 0) continue;
    const month = out[index]!;
    const amount = convertLine(line, ctx);
    month.total += amount;
    for (const key of keysOf(line)) {
      const at = slot.get(key) ?? (hasOther ? width - 1 : -1);
      if (at >= 0) month.values[at] = (month.values[at] ?? 0) + amount;
    }
  }
  return { keys, hasOther, months: out };
}
