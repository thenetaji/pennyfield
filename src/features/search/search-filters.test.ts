import { dateRange, NO_FILTERS, searchFilterCount } from "./search-filters";

describe("dateRange", () => {
  const today = "2026-12-20";

  it("covers this month up to today", () => {
    expect(dateRange("month", today)).toEqual({ from: "2026-12-01", to: today });
  });

  it("counts the last 3 months from the start of the month two months back", () => {
    expect(dateRange("3months", today)).toEqual({ from: "2026-10-01", to: today });
  });

  it("covers twelve months ending today", () => {
    expect(dateRange("12months", today)).toEqual({ from: "2025-12-21", to: today });
  });

  it("covers this year and last year", () => {
    expect(dateRange("year", today)).toEqual({ from: "2026-01-01", to: today });
    expect(dateRange("lastYear", today)).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  });
});

describe("searchFilterCount", () => {
  it("counts the filters that are set", () => {
    expect(searchFilterCount(NO_FILTERS)).toBe(0);
    expect(searchFilterCount({ ...NO_FILTERS, kind: "expense", amount: "over" })).toBe(2);
  });
});
