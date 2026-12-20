import type { DateKey } from "@pennyfield/dates";

import type { InvestmentSummary } from "@/db/repos/investments";
import type { InvestmentType } from "@/db/schema";

export type HoldingSort = "maturity" | "amount" | "rate" | "name";

export const HOLDING_SORT_LABELS: Record<HoldingSort, string> = {
  maturity: "Maturity",
  amount: "Amount",
  rate: "Rate",
  name: "Name",
};

/** Label for holdings with no platform set. */
export const NO_PLATFORM = "No platform";

/** The platform a holding was bought through, or `NO_PLATFORM`. */
export function platformOf(s: InvestmentSummary): string {
  return s.investment.platform.trim() || NO_PLATFORM;
}

export interface HoldingFilter {
  query: string;
  types: readonly InvestmentType[];
  platform: string | null;
  /** Only holdings maturing on or before this date. */
  maturesBy: DateKey | null;
}

/** Name, issuer, platform, reference or rating contains every word of the query, case ignored. */
export function matchesQuery(s: InvestmentSummary, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const inv = s.investment;
  const hay = [inv.name, inv.issuer, inv.platform, inv.reference, inv.rating, inv.note]
    .join(" ")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function filterHoldings(
  list: readonly InvestmentSummary[],
  filter: HoldingFilter,
): InvestmentSummary[] {
  return list.filter((s) => {
    const inv = s.investment;
    if (filter.types.length > 0 && !filter.types.includes(inv.type)) return false;
    if (filter.platform !== null && platformOf(s) !== filter.platform) return false;
    if (filter.maturesBy !== null && (!inv.maturityDate || inv.maturityDate > filter.maturesBy))
      return false;
    return matchesQuery(s, filter.query);
  });
}

/** Amount-weighted yearly rate of the holdings that have one; null when none do. */
export function weightedRate(list: readonly InvestmentSummary[]): number | null {
  let weighted = 0;
  let rated = 0;
  for (const s of list) {
    if (s.investment.rate === null) continue;
    weighted += s.investment.amount * s.investment.rate;
    rated += s.investment.amount;
  }
  return rated > 0 ? weighted / rated : null;
}

export interface HoldingGroupData {
  key: string;
  name: string;
  lots: InvestmentSummary[];
  amount: number;
  rate: number | null;
  /** Soonest maturity in the group. */
  maturity: DateKey | null;
}

function compareGroups(sort: HoldingSort) {
  return (a: HoldingGroupData, b: HoldingGroupData) => {
    switch (sort) {
      case "amount":
        return b.amount - a.amount || a.name.localeCompare(b.name);
      case "rate":
        return (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name);
      case "name":
        return a.name.localeCompare(b.name);
      default:
        return (a.maturity ?? "9").localeCompare(b.maturity ?? "9") || a.name.localeCompare(b.name);
    }
  };
}

/** Buys of the same issuer and type, e.g. several UGRO series, shown as one holding; sorted as asked. */
export function groupHoldings(
  list: readonly InvestmentSummary[],
  sort: HoldingSort = "maturity",
): HoldingGroupData[] {
  const groups = new Map<string, HoldingGroupData>();
  for (const s of list) {
    const inv = s.investment;
    const name = (inv.issuer || inv.name).trim();
    const key = `${inv.type}:${name.toLowerCase()}`;
    const g = groups.get(key) ?? { key, name: inv.name, lots: [], amount: 0, rate: null, maturity: null };
    g.lots.push(s);
    g.amount += inv.amount;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    g.lots.sort((a, b) =>
      (a.investment.maturityDate ?? "9").localeCompare(b.investment.maturityDate ?? "9"),
    );
    g.rate = weightedRate(g.lots);
    g.maturity = g.lots[0]?.investment.maturityDate ?? null;
  }
  return [...groups.values()].sort(compareGroups(sort));
}

export interface Slice<K extends string> {
  key: K;
  amount: number;
  count: number;
  rate: number | null;
  /** Part of the total, 0-1. */
  share: number;
}

function slices<K extends string>(
  list: readonly InvestmentSummary[],
  keyOf: (s: InvestmentSummary) => K,
): Slice<K>[] {
  const total = list.reduce((n, s) => n + s.investment.amount, 0);
  const by = new Map<K, InvestmentSummary[]>();
  for (const s of list) {
    const key = keyOf(s);
    by.set(key, [...(by.get(key) ?? []), s]);
  }
  return [...by.entries()]
    .map(([key, own]) => {
      const amount = own.reduce((n, s) => n + s.investment.amount, 0);
      return {
        key,
        amount,
        count: own.length,
        rate: weightedRate(own),
        share: total > 0 ? amount / total : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key));
}

/** Money per platform, largest first; holdings with no platform are grouped under `NO_PLATFORM`. */
export function platformBreakdown(list: readonly InvestmentSummary[]): Slice<string>[] {
  return slices(list, platformOf);
}

/** Money per kind of investment, largest first. */
export function typeBreakdown(list: readonly InvestmentSummary[]): Slice<InvestmentType>[] {
  return slices(list, (s) => s.investment.type);
}

/** How far through its term a holding is, 0-1; null without a maturity date. */
export function termProgress(
  inv: { buyDate: DateKey; maturityDate: DateKey | null },
  today: DateKey,
): number | null {
  if (!inv.maturityDate) return null;
  const start = Date.parse(inv.buyDate);
  const end = Date.parse(inv.maturityDate);
  const now = Date.parse(today);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

export interface NextPayment {
  dateKey: DateKey;
  amount: number;
  /** Principal or maturity rather than interest. */
  principal: boolean;
}

/** The first payment still to come for each investment, after today; several on one day add up. */
export function nextPayments(
  payments: readonly {
    investmentId: string;
    dateKey: string;
    amount: number;
    payoutId?: string;
    kind: string;
  }[],
  today: DateKey,
): Map<string, NextPayment> {
  const out = new Map<string, NextPayment>();
  for (const p of payments) {
    if (p.payoutId || p.dateKey <= today) continue;
    const principal = p.kind === "principal" || p.kind === "maturity";
    const seen = out.get(p.investmentId);
    if (!seen || p.dateKey < seen.dateKey)
      out.set(p.investmentId, { dateKey: p.dateKey, amount: p.amount, principal });
    else if (p.dateKey === seen.dateKey)
      out.set(p.investmentId, {
        ...seen,
        amount: seen.amount + p.amount,
        principal: seen.principal || principal,
      });
  }
  return out;
}
