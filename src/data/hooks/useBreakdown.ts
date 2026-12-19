import type { DateKey, Period, PeriodSettings } from "@pennyfield/dates";
import { useLiveData } from "@/data/use-live-data";
import { scopeKey, type BreakdownBy, type InsightsScope } from "@/lib/insights";
import {
  readBreakdown,
  readMonthlyTrend,
  type Breakdown,
  type BreakdownOptions,
  type MonthlyTrend,
} from "./breakdown";

export type {
  Breakdown,
  BreakdownOptions,
  BreakdownSlice,
  SlicePart,
  BreakdownTarget,
  MonthlyTrend,
  TrendSeries,
} from "./breakdown";

/**
 * The selected period's total split by category, group, side, tag, tag group, account or merchant (Insights breakdown),
 * inside an optional drill-down path and with each slice optionally split by a second dimension.
 */
export function useBreakdown(
  period: Period,
  kind: "expense" | "income",
  by: BreakdownBy,
  scope?: InsightsScope,
  options: BreakdownOptions = {},
): Breakdown {
  const path = (options.path ?? []).map((s) => `${s.by}=${s.key}`).join(">");
  return useLiveData(
    [
      "transactions",
      "transaction_splits",
      "transaction_tags",
      "categories",
      "tags",
      "tag_groups",
      "accounts",
      "fx_rates",
      "settings",
    ],
    `${period.from}:${period.to}:${kind}:${by}:${scopeKey(scope)}:${path}:${options.splitBy ?? ""}`,
    (db) => readBreakdown(db, period, kind, by, scope, options),
  );
}

/** Months ending at `endRef`, stacked by the largest buckets of `by` (Insights monthly trend). */
export function useMonthlyTrend(
  endRef: DateKey,
  count: number,
  kind: "expense" | "income",
  by: BreakdownBy,
  settings: PeriodSettings,
  scope?: InsightsScope,
): MonthlyTrend {
  return useLiveData(
    [
      "transactions",
      "transaction_splits",
      "transaction_tags",
      "categories",
      "tags",
      "tag_groups",
      "accounts",
      "fx_rates",
      "settings",
    ],
    `trend:${endRef}:${count}:${kind}:${by}:${settings.weekStart}:${settings.monthStart}:${scopeKey(scope)}`,
    (db) => readMonthlyTrend(db, endRef, count, kind, by, settings, scope),
  );
}
