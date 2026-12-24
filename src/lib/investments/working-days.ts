import { addDays, weekday, type DateKey } from "@pennyfield/dates";

/** National holidays, for years whose market list isn't added below. */
const EVERY_YEAR = new Set(["01-26", "08-15", "10-02", "12-25"]);
/**
 * Weekdays when Indian markets or bank settlement are closed. Eid and Muharram can move by a day.
 *
 * TODO(every December): add next year's line, from the NSE holiday circular (trading and settlement holidays).
 * NSE publishes it in mid to late December. Next one: 2028, due December 2027. Until a year is added, only
 * weekends and the national holidays above are skipped.
 */
const BY_YEAR: Record<string, readonly string[]> = {
  "2027": ["02-19", "03-10", "03-22", "03-26", "04-01", "04-07", "04-14", "04-15", "04-19", "05-17", "06-16", "10-29"],
};

export function isWorkingDay(key: DateKey): boolean {
  const date = key.slice(5);
  return weekday(key) < 6 && !EVERY_YEAR.has(date) && !BY_YEAR[key.slice(0, 4)]?.includes(date);
}

function shift(key: DateKey, step: 1 | -1): DateKey {
  let day = key;
  while (!isWorkingDay(day)) day = addDays(day, step);
  return day;
}

/** When Indian bond money due on `key` arrives: interest on the next working day, principal on the one before. */
export const paymentDay = (key: DateKey, kind: "interest" | "principal"): DateKey =>
  shift(key, kind === "interest" ? 1 : -1);
