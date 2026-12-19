import { listAccounts } from "@/db/repos/accounts";
import { listCategories } from "@/db/repos/categories";
import { detailedLines } from "@/db/repos/insight-lines";
import { tagLinks } from "@/db/repos/reports";
import { listTagGroups, listTags } from "@/db/repos/tags";
import type { CategoryRow } from "@/db/schema";
import type { Db } from "@/db/types";
import type { DateKey, Period, PeriodSettings } from "@pennyfield/dates";
import {
  KEY,
  breakdownKeys,
  breakdownTotals,
  canOverlap,
  categoryKey,
  inPath,
  monthPeriodsEnding,
  monthlyStacks,
  parseKey,
  sideName,
  sumLines,
  tagGroupIdOf,
  type BreakdownBy,
  type BreakdownLookups,
  type BreakdownTotal,
  type DetailedLine,
  type InsightsScope,
  type PathStep,
  type StackMonth,
} from "@/lib/insights";
import { conversionContext } from "./summary";

/** Where tapping a slice goes; null when it has no screen (uncategorised, untagged, merchants, groups). */
export type BreakdownTarget =
  | { type: "category"; id: string }
  | { type: "tag"; id: string }
  | { type: "account"; id: string }
  | null;

/** How a bucket key is shown: name, icon, palette colour and screen. */
export interface SliceMeta {
  name: string;
  icon: string;
  /** Category palette key. */
  color: string;
  target: BreakdownTarget;
}

/** One part of a slice when it is split by a second dimension. */
export interface SlicePart {
  key: string;
  name: string;
  /** Category palette key. */
  color: string;
  amount: number;
  /** Share of the slice, 0-100. */
  percent: number;
}

export interface BreakdownSlice extends SliceMeta {
  key: string;
  amount: number;
  percent: number;
  count: number;
  /** The categories inside a group or side, largest first; empty for every other slice. */
  children: BreakdownSlice[];
  /** The slice split by the second dimension, largest first (at most four, then Other); empty when not splitting. */
  parts: SlicePart[];
}

export interface Breakdown {
  currency: string;
  kind: "expense" | "income";
  by: BreakdownBy;
  total: number;
  /** Whether one entry can count in two slices, so the slices may add up past the total. */
  overlaps: boolean;
  /** Largest first. */
  slices: BreakdownSlice[];
}

export interface BreakdownOptions {
  /** Drill-down steps the lines must fall inside, outermost first. */
  path?: readonly Pick<PathStep, "by" | "key">[];
  /** A second dimension to split each slice by. */
  splitBy?: BreakdownBy | null;
}

/** Parts shown per slice before the rest folds into Other. */
const PART_LIMIT = 4;

const needsTags = (bys: readonly (BreakdownBy | null | undefined)[]) =>
  bys.some((b) => b === "tag" || (b != null && tagGroupIdOf(b) !== null));

type Describe = (
  row: Pick<BreakdownTotal, "key" | "categoryId" | "title">,
) => SliceMeta;

/** Lookups for `breakdownKeys` and a describer for the keys it produces. */
function breakdownContext(
  db: Db,
  kind: "expense" | "income",
  bys: readonly (BreakdownBy | null | undefined)[],
  range: { from: string; to: string },
): {
  lookups: BreakdownLookups;
  describe: Describe;
  category: (id: string | null) => CategoryRow | null;
} {
  const categories = new Map(
    listCategories(db, kind, { includeArchived: true }).map((c) => [c.id, c]),
  );
  const withTags = needsTags(bys);
  const links = withTags ? tagLinks(db, range) : new Map<string, string[]>();
  const tags = withTags
    ? new Map(listTags(db).map((t) => [t.id, t]))
    : new Map<string, ReturnType<typeof listTags>[number]>();
  const groups = withTags
    ? new Map(listTagGroups(db).map((g) => [g.id, g]))
    : new Map<string, ReturnType<typeof listTagGroups>[number]>();
  const accounts =
    bys.includes("account")
      ? new Map(
          listAccounts(db, { includeArchived: true }).map((a) => [a.id, a]),
        )
      : new Map();
  const category = (id: string | null): CategoryRow | null =>
    id ? (categories.get(id) ?? null) : null;
  const lookups: BreakdownLookups = {
    groupOf: (id) => category(id)?.groupName ?? null,
    sideOf: (id, override) =>
      sideName(override, category(id)?.isBusiness ?? false),
    tagsOf: (id) => links.get(id) ?? [],
    tagGroupOf: (id) => tags.get(id)?.groupId ?? null,
    exclusive: (id) => groups.get(id)?.exclusive ?? true,
  };
  const describe: Describe = (row) => {
    const { prefix, id } = parseKey(row.key);
    const lead = category(row.categoryId);
    switch (prefix) {
      case KEY.side:
        return {
          name: id,
          icon: id === "Business" ? "business" : "person",
          color: lead?.color ?? "gray",
          target: null,
        };
      case KEY.group:
        return {
          name: id,
          icon: "square.grid.2x2",
          color: lead?.color ?? "gray",
          target: null,
        };
      case KEY.tag: {
        const tag = tags.get(id);
        return {
          name: tag?.name ?? "Untagged",
          icon: "tag.fill",
          color: tag?.color ?? "gray",
          target: tag ? { type: "tag", id: tag.id } : null,
        };
      }
      case KEY.tagGroup: {
        const tag = id.startsWith("~") ? undefined : tags.get(id);
        const group = groups.get(id.startsWith("~") ? id.slice(1) : (tag?.groupId ?? ""));
        return {
          name: tag?.name ?? (group ? `No ${group.name}` : "None"),
          icon: "tag.fill",
          color: tag?.color ?? "gray",
          target: null,
        };
      }
      case KEY.account: {
        const account = accounts.get(id);
        return {
          name: account?.name ?? "Deleted account",
          icon: account?.icon ?? "creditcard.fill",
          color: account?.color ?? "gray",
          target: account ? { type: "account", id: account.id } : null,
        };
      }
      case KEY.merchant:
        return {
          name: id === "" ? "No title" : row.title,
          icon: lead?.icon ?? "tag.fill",
          color: id === "" ? "gray" : (lead?.color ?? "gray"),
          target: null,
        };
      default: {
        const c = category(id || null);
        return {
          name: c?.name ?? "Uncategorised",
          icon: c?.icon ?? "tag.fill",
          color: c?.color ?? "gray",
          target: c ? { type: "category", id: c.id } : null,
        };
      }
    }
  };
  return { lookups, describe, category };
}

export function readBreakdown(
  db: Db,
  period: Period,
  kind: "expense" | "income",
  by: BreakdownBy,
  scope?: InsightsScope,
  options: BreakdownOptions = {},
): Breakdown {
  const ctx = conversionContext(db);
  const range = { from: period.from, to: period.to };
  const path = options.path ?? [];
  const splitBy = options.splitBy ?? null;
  const { lookups, describe } = breakdownContext(
    db,
    kind,
    [by, splitBy, ...path.map((step) => step.by)],
    range,
  );
  const all = detailedLines(db, range, scope);
  const lines =
    path.length === 0 ? all : all.filter((l) => inPath(l, path, lookups));
  const total = sumLines(lines, kind, range, ctx);
  const keysOf = (l: DetailedLine) => breakdownKeys(by, l, lookups);
  const slice = (row: BreakdownTotal): BreakdownSlice => ({
    ...describe(row),
    key: row.key,
    amount: row.amount,
    percent: row.percent,
    count: row.count,
    children: [],
    parts: [],
  });
  const linesIn = (key: string) =>
    lines.filter((l) => keysOf(l).includes(key));
  /** Shares of the level's total, so nested rows read against the same 100%. */
  const ofTotal = (amount: number) =>
    total <= 0 ? 0 : Math.round((amount * 100) / total);

  const slices = breakdownTotals(lines, kind, range, ctx, keysOf).map(
    (row) => {
      const out = slice(row);
      const prefix = parseKey(row.key).prefix;
      const inside =
        prefix === KEY.group || prefix === KEY.side || splitBy !== null
          ? linesIn(row.key)
          : [];
      if (prefix === KEY.group || prefix === KEY.side)
        out.children = breakdownTotals(inside, kind, range, ctx, (l) => [
          categoryKey(l.categoryId),
        ])
          .map((child) => ({ ...slice(child), percent: ofTotal(child.amount) }))
          .filter((child) => child.target !== null);
      if (splitBy !== null) {
        const rows = breakdownTotals(inside, kind, range, ctx, (l) =>
          breakdownKeys(splitBy, l, lookups),
        );
        const shown = rows.slice(0, PART_LIMIT).map((part) => {
          const meta = describe(part);
          return {
            key: part.key,
            name: meta.name,
            color: meta.color,
            amount: part.amount,
            percent: part.percent,
          };
        });
        const rest = rows.slice(PART_LIMIT);
        if (rest.length > 0) {
          const amount = rest.reduce((sum, r) => sum + r.amount, 0);
          shown.push({
            key: "other",
            name: "Other",
            color: "gray",
            amount,
            percent: rest.reduce((sum, r) => sum + r.percent, 0),
          });
        }
        out.parts = shown;
      }
      return out;
    },
  );

  return {
    currency: ctx.displayCurrency,
    kind,
    by,
    total,
    overlaps: canOverlap(by, lookups),
    slices,
  };
}

export interface TrendSeries extends SliceMeta {
  key: string;
  /** Total over the whole range. */
  amount: number;
}

export interface MonthlyTrend {
  currency: string;
  kind: "expense" | "income";
  by: BreakdownBy;
  /** Bottom of the stack first; the last one is Other when the range had more buckets. */
  series: TrendSeries[];
  months: StackMonth[];
}

/** The `count` months ending at `endRef`, each split into the largest buckets of `by` plus Other. */
export function readMonthlyTrend(
  db: Db,
  endRef: DateKey,
  count: number,
  kind: "expense" | "income",
  by: BreakdownBy,
  settings: PeriodSettings,
  scope?: InsightsScope,
): MonthlyTrend {
  const ctx = conversionContext(db);
  const months = monthPeriodsEnding(endRef, count, settings);
  const range = { from: months[0]!.from, to: months[months.length - 1]!.to };
  const lines = detailedLines(db, range, scope);
  const { lookups, describe } = breakdownContext(db, kind, [by], range);
  const keysOf = (l: (typeof lines)[number]) => breakdownKeys(by, l, lookups);
  const ranked = new Map(
    breakdownTotals(lines, kind, range, ctx, keysOf).map((r) => [r.key, r]),
  );
  const stacks = monthlyStacks(lines, kind, months, ctx, keysOf, 5);
  const series: TrendSeries[] = stacks.keys.map((key) => {
    const row = ranked.get(key);
    return {
      ...describe({
        key,
        categoryId: row?.categoryId ?? null,
        title: row?.title ?? "",
      }),
      key,
      amount: row?.amount ?? 0,
    };
  });
  if (stacks.hasOther)
    series.push({
      key: "other",
      name: "Other",
      icon: "ellipsis.circle.fill",
      color: "gray",
      target: null,
      amount: stacks.months.reduce(
        (sum, m) => sum + (m.values[m.values.length - 1] ?? 0),
        0,
      ),
    });
  return {
    currency: ctx.displayCurrency,
    kind,
    by,
    series,
    months: stacks.months,
  };
}
