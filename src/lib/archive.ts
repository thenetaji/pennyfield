import { addDays, makeKey, monthShort, parseKey, type DateKey } from "@pennyfield/dates";

import { resolveTaxRules, taxYearOf, taxYearStartMonth, type TaxRulesSetting } from "./investments/tax";

/**
 * The Archive setting: "year" or "financial_year" roll over on their own each year; a date (from before these
 * existed) stays fixed; null is off.
 */
export type ArchiveSetting = "year" | "financial_year" | string | null;

/** The last archived day for `today`: entries on or before it are left out of totals. */
export function archiveCutoff(setting: ArchiveSetting, today: DateKey, fyStartMonth: number): DateKey | null {
  if (setting === "year") return `${parseKey(today).year - 1}-12-31`;
  if (setting === "financial_year") {
    const start = makeKey(taxYearOf(today, fyStartMonth), fyStartMonth, 1);
    return addDays(start, -1);
  }
  return setting;
}

/** The first day All time covers: the first entry, but never inside the archive. */
export function allTimeStart(firstEntry: DateKey | null, cutoff: DateKey | null, today: DateKey): DateKey {
  const since = firstEntry && firstEntry < today ? firstEntry : today;
  if (!cutoff) return since;
  const after = addDays(cutoff, 1);
  if (after <= since) return since;
  return after < today ? after : today;
}

/** "Apr–Mar" for a financial year starting in April. */
export function yearSpan(startMonth: number): string {
  const end = startMonth === 1 ? 12 : startMonth - 1;
  return `${monthShort(startMonth)}–${monthShort(end)}`;
}

/** What the Archive row shows. */
export function archiveLabel(setting: ArchiveSetting, fyStartMonth: number): string {
  if (setting === null) return "Off";
  if (setting === "year") return "Each year";
  if (setting === "financial_year") return `Each ${yearSpan(fyStartMonth)} year`;
  const { year, month, day } = parseKey(setting);
  return `Up to ${day} ${monthShort(month)} ${year}`;
}

/** The month the financial year starts in: April under Indian rules, else the month set on the Tax by year page. */
export function fyStartMonth(settings: {
  tax_rules: TaxRulesSetting;
  display_currency: string;
  tax_year_start_month: number;
}): number {
  return taxYearStartMonth(resolveTaxRules(settings.tax_rules, settings.display_currency), settings.tax_year_start_month);
}
