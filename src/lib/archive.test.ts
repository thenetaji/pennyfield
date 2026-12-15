import { archiveCutoff, archiveLabel } from "./archive";

describe("archiveCutoff", () => {
  it("rolls the calendar year over on 1 January", () => {
    expect(archiveCutoff("year", "2026-12-13", 4)).toBe("2025-12-31");
    expect(archiveCutoff("year", "2027-01-01", 4)).toBe("2026-12-31");
  });

  it("rolls the financial year over on its first day", () => {
    expect(archiveCutoff("financial_year", "2026-12-13", 4)).toBe("2026-03-31");
    expect(archiveCutoff("financial_year", "2027-03-31", 4)).toBe("2026-03-31");
    expect(archiveCutoff("financial_year", "2027-04-01", 4)).toBe("2027-03-31");
    expect(archiveCutoff("financial_year", "2026-12-13", 7)).toBe("2026-06-30");
  });

  it("keeps a fixed date and treats null as off", () => {
    expect(archiveCutoff("2025-03-31", "2026-12-13", 4)).toBe("2025-03-31");
    expect(archiveCutoff(null, "2026-12-13", 4)).toBeNull();
    expect(archiveLabel("financial_year", 4)).toBe("Each Apr–Mar year");
  });
});
