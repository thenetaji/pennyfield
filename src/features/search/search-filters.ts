import { addDays, addMonths, makeKey, parseKey, type DateKey } from "@pennyfield/dates";

import type { TransactionKind } from "@/db/schema";

export type DateRangeKey = "month" | "3months" | "12months" | "year" | "lastYear";

export const DATE_RANGE_LABELS: Record<DateRangeKey, string> = {
  month: "This month",
  "3months": "Last 3 months",
  "12months": "Last 12 months",
  year: "This year",
  lastYear: "Last year",
};

/** Inclusive dates for a range, counted from today in calendar months. */
export function dateRange(key: DateRangeKey, today: DateKey): { from: DateKey; to: DateKey } {
  const { year, month } = parseKey(today);
  const firstOfMonth = makeKey(year, month, 1);
  switch (key) {
    case "month":
      return { from: firstOfMonth, to: today };
    case "3months":
      return { from: addMonths(firstOfMonth, -2), to: today };
    case "12months":
      return { from: addDays(addMonths(today, -12), 1), to: today };
    case "year":
      return { from: makeKey(year, 1, 1), to: today };
    case "lastYear":
      return { from: makeKey(year - 1, 1, 1), to: makeKey(year - 1, 12, 31) };
  }
}

export type AmountRangeKey = "under" | "small" | "mid" | "large" | "over";

/** Whole units of the display currency; null is open-ended. */
export const AMOUNT_RANGES: Record<AmountRangeKey, { min: number | null; max: number | null }> = {
  under: { min: null, max: 500 },
  small: { min: 500, max: 2000 },
  mid: { min: 2000, max: 10000 },
  large: { min: 10000, max: 50000 },
  over: { min: 50000, max: null },
};

export const SEARCH_KIND_LABELS: Record<TransactionKind, string> = {
  expense: "Expense",
  income: "Income",
  transfer: "Transfer",
  lent: "Lent",
  borrowed: "Borrowed",
  repaid_to_me: "Repaid to me",
  repaid_by_me: "Repaid by me",
};

export interface SearchFilters {
  kind: TransactionKind | null;
  dates: DateRangeKey | null;
  categoryId: string | null;
  accountId: string | null;
  amount: AmountRangeKey | null;
}

export const NO_FILTERS: SearchFilters = {
  kind: null,
  dates: null,
  categoryId: null,
  accountId: null,
  amount: null,
};

export function searchFilterCount(f: SearchFilters): number {
  return [f.kind, f.dates, f.categoryId, f.accountId, f.amount].filter((v) => v !== null).length;
}
