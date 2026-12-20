import { create } from "zustand";

import { convertWithRates, minorDigits, type RateLookup } from "@pennyfield/money";

import type { TransactionKind } from "@/db/schema";

type ActivityFilterState = {
  kinds: TransactionKind[];
  categoryId: string | null;
  accountId: string | null;
  /** Only transactions with a memo. */
  memoOnly: boolean;
  /** Only amounts at least this, in whole units of the display currency. */
  minAmount: number | null;
  /** Only amounts at most this, in whole units of the display currency. */
  maxAmount: number | null;
  /** Show money that went out and came back as its two entries instead of one folded row. */
  showRoundTrips: boolean;
  /** The period Activity is showing, published by the screen so the sheet can count matches. */
  period: { from: string; to: string };
  setPeriod: (period: { from: string; to: string }) => void;
  toggleKind: (kind: TransactionKind) => void;
  setCategory: (id: string | null) => void;
  setAccount: (id: string | null) => void;
  toggleMemo: () => void;
  setMinAmount: (value: number | null) => void;
  setMaxAmount: (value: number | null) => void;
  toggleRoundTrips: () => void;
  clear: () => void;
};

/** Activity filters live outside the screen so the filter sheet and the chip row share them. */
export const useActivityFilters = create<ActivityFilterState>((set) => ({
  kinds: [],
  categoryId: null,
  accountId: null,
  memoOnly: false,
  minAmount: null,
  maxAmount: null,
  showRoundTrips: false,
  period: { from: "0000-01-01", to: "9999-12-31" },
  setPeriod: (period) =>
    set((s) =>
      s.period.from === period.from && s.period.to === period.to
        ? s
        : { period },
    ),
  toggleKind: (kind) =>
    set((s) => ({
      kinds: s.kinds.includes(kind)
        ? s.kinds.filter((k) => k !== kind)
        : [...s.kinds, kind],
    })),
  setCategory: (categoryId) => set({ categoryId }),
  setAccount: (accountId) => set({ accountId }),
  toggleMemo: () => set((s) => ({ memoOnly: !s.memoOnly })),
  setMinAmount: (minAmount) => set({ minAmount }),
  setMaxAmount: (maxAmount) => set({ maxAmount }),
  toggleRoundTrips: () => set((s) => ({ showRoundTrips: !s.showRoundTrips })),
  clear: () =>
    set({
      kinds: [],
      categoryId: null,
      accountId: null,
      memoOnly: false,
      minAmount: null,
      maxAmount: null,
    }),
}));

export function activeFilterCount(
  state: Pick<ActivityFilterState, "kinds" | "categoryId" | "accountId"> &
    Partial<Pick<ActivityFilterState, "memoOnly" | "minAmount" | "maxAmount">>,
): number {
  return (
    state.kinds.length +
    (state.categoryId ? 1 : 0) +
    (state.accountId ? 1 : 0) +
    (state.memoOnly ? 1 : 0) +
    (state.minAmount ? 1 : 0) +
    (state.maxAmount !== null && state.maxAmount !== undefined ? 1 : 0)
  );
}

/** Memo and amount filters, which run on loaded rows: amounts compare in the display currency, whole units. */
export function passesExtras(
  item: { amount: number; currency: string; memo: string },
  filter: { memoOnly: boolean; minAmount: number | null; maxAmount: number | null },
  money: { displayCurrency: string; rates: RateLookup },
): boolean {
  if (filter.memoOnly && item.memo.trim() === "") return false;
  if (filter.minAmount === null && filter.maxAmount === null) return true;
  const unit = 10 ** minorDigits(money.displayCurrency);
  const amount = Math.abs(
    convertWithRates(item.amount, item.currency, money.displayCurrency, money.rates),
  );
  if (filter.minAmount !== null && amount < filter.minAmount * unit) return false;
  if (filter.maxAmount !== null && amount > filter.maxAmount * unit) return false;
  return true;
}

/** "250" or "1,500" to whole units; empty or anything else is null. */
export function parseWhole(text: string): number | null {
  const clean = text.trim().replace(/[,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}

/** Steps the quick amount chip goes through, in whole units; then off. */
export const AMOUNT_STEPS = [500, 1000, 5000, 10000] as const;

export function nextAmountStep(current: number | null): number | null {
  if (current === null) return AMOUNT_STEPS[0];
  const i = AMOUNT_STEPS.indexOf(current as (typeof AMOUNT_STEPS)[number]);
  return i >= 0 && i < AMOUNT_STEPS.length - 1 ? AMOUNT_STEPS[i + 1]! : null;
}

export function useActiveFilterCount(): number {
  return useActivityFilters((s) => activeFilterCount(s));
}
