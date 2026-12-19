import { parseCsv, stringifyCsv } from "@/lib/csv/csv";
import { parseStableDate, parseStableReports, toInvestmentPlan } from "./stable-import";

const investment = [
  ["Stable Bonds"],
  ["CONSOLIDATED INVESTMENT REPORT"],
  ["Date", "ISIN", "Bond Name", "Demat Account No", "Transaction Type", "Quantity (Units)", "YTM (%)", "Invested Amount (INR)", "Accrued at Buy (INR)", "Total Value (INR)", "Price / Unit (INR)", "Face Value (INR)", "Acquisition Cost (INR)"],
  ["Nov 25, 2026", "INE14H407165", "Finnable Credit Private Limited", "1210100001893208", "Buy", "3.0", "10.75", "30020.15", "-9.04", "30029.19", "10009.73", "10000.0", "29.19"],
];
const holdings = [
  ["Stable Bonds"],
  ["HOLDINGS REPORT"],
  ["ISIN", "Security Name", "Maturity", "Current Balance (Units)", "Total Invested (INR)"],
  ["INE14H407165", "Finnable Credit Private Limited Apr'29", "Apr 29, 2029", "3.0", "30020.15"],
];
const cashflow = [
  ["Stable Bonds"],
  ["UPCOMING CASHFLOW"],
  ["Date", "Bond Name", "ISIN", "Units", "Principal (INR)", "Interest before TDS (INR)", "Interest after TDS (INR)", "TDS (INR)", "Amount in Bank (INR)", "Payout Type"],
  ["Dec 26, 2026", "Finnable Credit Private Limited", "INE14H407165", "3.0", "0.0", "271.23", "244.11", "27.12", "244.11", "Interest"],
  ["Jan 26, 2027", "Finnable Credit Private Limited", "INE14H407165", "3.0", "0.0", "271.23", "244.11", "27.12", "244.11", "Interest"],
  ["May 06, 2027", "Finnable Credit Private Limited", "INE14H407165", "3.0", "30020.26", "0.0", "0.0", "0.0", "30020.26", "Auto-sell"],
  ["MONTHLY CASHFLOW SUMMARY"],
];

describe("parseStableReports", () => {
  const [bond] = parseStableReports([[investment, holdings, cashflow]]);

  it("merges the three reports per ISIN", () => {
    expect(bond).toMatchObject({
      isin: "INE14H407165",
      name: "Finnable Credit Private Limited",
      buyDate: "2026-11-25",
      invested: 30020.15,
      maturityDate: "2029-04-29",
      sellDate: "2027-05-06",
    });
    expect(bond.payouts).toHaveLength(3);
  });

  it("plans a monthly bond sold before maturity", () => {
    const plan = toInvestmentPlan(bond, { digits: 2 });
    if ("skipped" in plan) throw new Error("unexpected skip");
    expect(plan.input).toMatchObject({
      amount: 3002015,
      payout: "monthly",
      maturityDate: "2027-05-06",
      firstPayoutDate: "2026-12-26",
      redemptionAmount: 3002026,
      units: 3,
      faceValue: 1000000,
      cleanPrice: 1000973,
      accruedAtBuy: -904,
      note: "Matures 2029-04-29",
    });
  });

  it("averages the price over several buys and sums accrued interest", () => {
    const second = [...investment[3]];
    second[0] = "Nov 26, 2026";
    second[5] = "1.0";
    second[8] = "-1.0";
    second[10] = "10013.73";
    const [b] = parseStableReports([[[...investment, second], holdings, cashflow]]);
    expect(b.price).toBeCloseTo(10010.73);
    expect(b.accrued).toBeCloseTo(-10.04);
  });

  it("skips a bond known only from the cashflow report", () => {
    const [only] = parseStableReports([[cashflow]]);
    expect(toInvestmentPlan(only, { digits: 2 })).toEqual({ skipped: "missing_amount" });
  });
});

  it("recognizes a Stable investment report shared as CSV with its header in the first row", () => {
    const csv = stringifyCsv([investment[2], investment[3]]);
    const [bond] = parseStableReports([[parseCsv(csv)]]);
    expect(bond).toMatchObject({
      isin: "INE14H407165", buyDate: "2026-11-25", invested: 30020.15,
    });
  });

describe("report format variants", () => {
  it("finds headers below report metadata and accepts day-first dates", () => {
    const report = [
      ["Stable Bonds"],
      ["CONSOLIDATED INVESTMENT REPORT"],
      ["Generated on", "19 Dec 2026"],
      [],
      ["Invested Amount (INR)", "Date", "ISIN", "Bond Name", "Transaction Type", "Quantity (Units)", "YTM (%)", "Price / Unit (INR)", "Accrued at Buy (INR)", "Face Value (INR)"],
      ["30020.15", "25 Nov 2026", "INE14H407165", "Finnable Credit Private Limited", "Buy", "3.0", "10.75", "10009.73", "-9.04", "10000.0"],
    ];
    const flows = [
      ["Stable Bonds"],
      ["UPCOMING CASHFLOW"],
      [],
      ["Bond Name", "Date", "ISIN", "Units", "Principal (INR)", "Interest before TDS (INR)", "Interest after TDS (INR)", "TDS (INR)", "Amount in Bank (INR)", "Payout Type"],
      ["Finnable Credit Private Limited", "26 Dec 2026", "INE14H407165", "3.0", "0.0", "271.23", "244.11", "27.12", "244.11", "Interest"],
      ["Finnable Credit Private Limited", "06 May 2027", "INE14H407165", "3.0", "30020.26", "0.0", "0.0", "0.0", "30020.26", "Auto-sell"],
    ];
    const [bond] = parseStableReports([[report, flows]]);
    expect(bond).toMatchObject({
      isin: "INE14H407165",
      buyDate: "2026-11-25",
      invested: 30020.15,
      units: 3,
      faceValue: 10000,
      sellDate: "2027-05-06",
    });
    expect(bond?.payouts).toHaveLength(2);
  });

  it("parses dates with a time suffix and several separator styles", () => {
    expect(parseStableDate("Nov 25, 2026, 12:00:00 AM")).toBe("2026-11-25");
    expect(parseStableDate("25-Nov-2026")).toBe("2026-11-25");
    expect(parseStableDate("25/11/2026")).toBe("2026-11-25");
    expect(parseStableDate("2026/11/25")).toBe("2026-11-25");
  });
});
