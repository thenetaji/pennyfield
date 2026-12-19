import { parseCsv, stringifyCsv } from "@/lib/csv/csv";
import {
  parseBondReports,
  parseStableDate,
  parseStableReports,
  toInvestmentPlan,
} from "./stable-import";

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

  it("keeps the issuer maturity date separate from a scheduled sale", () => {
    const plan = toInvestmentPlan(bond, { digits: 2 });
    if ("skipped" in plan) throw new Error("unexpected skip");
    expect(plan.input).toMatchObject({
      amount: 3002015,
      payout: "monthly",
      maturityDate: "2029-04-29",
      firstPayoutDate: "2026-12-26",
      redemptionAmount: 3002026,
      units: 3,
      faceValue: 1000000,
      cleanPrice: 1000973,
      accruedAtBuy: -904,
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

describe("all Stable Bonds report types", () => {
  const reportRows = [
    ["Stable Bonds"],
    ["CONSOLIDATED INVESTMENT REPORT"],
    ["BUY TRANSACTIONS"],
    ["Date", "ISIN", "Bond Name", "Transaction Type", "Quantity (Units)", "YTM (%)", "Invested Amount (INR)", "Accrued at Buy (INR)", "Price / Unit (INR)", "Face Value (INR)"],
    ["Dec 01, 2026", "INE389Z07112", "Profectus Capital Private Limited", "Buy", "2", "8.55", "19998.94", "24.66", "9987.14", "10000"],
    ["Nov 27, 2026", "INE583D07653", "UGRO Capital Limited", "Buy", "5", "9.25", "50249.69", "132.74", "10023.39", "10000"],
    ["Total", "", "", "", "7"],
    ["SELL TRANSACTIONS"],
    ["Date", "ISIN", "Bond Name", "Transaction Type", "Quantity (Units)", "Price / Unit (INR)", "Total Value (INR)", "Face Value (INR)"],
    ["Dec 10, 2026", "INE389Z07112", "Profectus Capital Private Limited", "Sell", "2", "10019.72", "20039.44", "10000"],
    ["Total", "", "", "", "2", "", "20039.44"],
    ["PAYOUT SUMMARY"],
    ["Date", "Bond Name", "ISIN Code", "Units", "Principal Repaid (INR)", "Interest before TDS (INR)", "Interest after TDS (INR)", "TDS Deducted (INR)"],
    ["Dec 18, 2026", "UGRO Capital Limited", "INE583D07653", "5", "0", "390.41", "351.37", "39.04"],
    ["Total", "", "", "5", "0", "390.41", "351.37", "39.04"],
  ];

  it("reads buys, sells and payouts from the investment report", () => {
    const bonds = parseStableReports([[reportRows]]);
    const sold = bonds.find((b) => b.isin === "INE389Z07112")!;
    expect(sold).toMatchObject({ sellDate: "2026-12-10" });
    expect(sold.payouts).toMatchObject([
      { dateKey: "2026-12-10", kind: "principal", gross: 20039.44, tds: 0, net: 20039.44, reportedPaid: true, sale: true },
    ]);
    const ugro = bonds.find((b) => b.isin === "INE583D07653")!;
    expect(ugro.payouts).toMatchObject([
      { dateKey: "2026-12-18", kind: "interest", gross: 390.41, tds: 39.04, net: 351.37, reportedPaid: true },
    ]);
  });

  it("reads the interest payout report and ignores accrued-at-trade rows", () => {
    const interest = [
      ["Stable Bonds"],
      ["INTEREST & PAYOUT"],
      ["PAYOUT SUMMARY"],
      ["Date", "Bond Name", "ISIN", "Type", "Principal Paid (INR)", "Interest Paid (INR)", "Accrued Interest at Buy / Sell (INR)", "Net Interest Earned (INR)", "TDS (INR)", "Amount in Bank (INR)"],
      ["Nov 25, 2026", "Kosamattam Finance Limited", "INE403Q07HB4", "Buy (accrued received)", "0", "0", "39.53", "39.53", "0", "39.53"],
      ["Dec 18, 2026", "UGRO Capital Limited", "INE583D07653", "Interest", "0", "390.41", "-132.74", "257.67", "39.04", "351.37"],
      ["TOTAL", "", "", "", "0", "390.41", "-15.13", "375.28", "39.04", "468.98"],
    ];
    const bonds = parseStableReports([[interest]]);
    expect(bonds).toHaveLength(1);
    expect(bonds[0]).toMatchObject({ isin: "INE583D07653", name: "UGRO Capital Limited" });
    expect(bonds[0]!.payouts).toMatchObject([
      { dateKey: "2026-12-18", kind: "interest", gross: 390.41, tds: 39.04, net: 351.37, reportedPaid: true },
    ]);
  });

  it("plans a bond from the capital gains report alone", () => {
    const gains = [
      ["Stable Bonds"],
      ["CAPITAL GAINS STATEMENT — BONDS | EXAMPLE"],
      ["SECTION A: REALISED CAPITAL GAINS (FY 2026-2027)"],
      ["#", "ISIN", "Bond Name", "Event Type", "Purchase Date", "Exit Date", "Qty", "Investment\nAmount (₹)", "Accrued\nInterest (₹)", "Cost @ Clean\nPrice (₹)", "Exit\nValue (₹)", "Capital Gain/\n(Loss) (₹)", "Holding\nDays", "STCG/LTCG", "Tax Rate"],
      ["1.0", "INE389Z07112", "Profectus Capital Feb'28", "Sell", "Dec 01, 2026", "Dec 10, 2026", "2.0", "19998.94", "24.66", "19974.28", "19970.4", "-3.88", "9.0", "STCG", "Slab Rate"],
      ["Total Short-Term Capital Gains (STCG)", "", "", "", "", "", "", "", "", "", "-3.88"],
    ];
    const [bond] = parseStableReports([[gains]]);
    expect(bond).toMatchObject({
      isin: "INE389Z07112",
      name: "Profectus Capital",
      buyDate: "2026-12-01",
      invested: 19998.94,
      units: 2,
      price: 9987.14,
      accrued: 24.66,
      sellDate: "2026-12-10",
    });
    const plan = toInvestmentPlan(bond!, { digits: 2 });
    expect("skipped" in plan).toBe(false);
  });

  it("reads per-bond cashflow sheets, including several blocks on one sheet", () => {
    const sheet = [
      ["Stable Bonds"],
      ["BOND CASHFLOW REPORT"],
      ["ISIN", "INE583D07653"],
      ["Bond", "UGRO Capital Limited Apr'27"],
      ["Issuer", "UGRO Capital Limited"],
      ["Weighted Avg YTM %", "0.0925"],
      ["CASHFLOW TIMELINE"],
      ["Date", "Transaction", "Amount (INR)"],
      ["46353.0", "Purchase", "-30141.04"],
      ["46356.0", "Purchase", "-20108.65"],
      ["46374.0", "Interest received", "390.41"],
      ["46377.0", "Receivable if sold today", "50137.46"],
      ["BOND CASHFLOW REPORT"],
      ["ISIN", "INE389Z07112"],
      ["Bond", "Profectus Capital Private Limited Feb'28"],
      ["Issuer", "Profectus Capital Private Limited"],
      ["CASHFLOW TIMELINE"],
      ["Date", "Transaction", "Amount (INR)"],
      ["46357.0", "Purchase", "-19998.94"],
      ["46366.0", "Principal received (Sold)", "20039.44"],
    ];
    const bonds = parseStableReports([[sheet]]);
    const ugro = bonds.find((b) => b.isin === "INE583D07653")!;
    expect(ugro).toMatchObject({
      buyDate: "2026-11-27",
      invested: 50249.69,
      ytm: 9.25,
      name: "UGRO Capital Limited",
    });
    expect(ugro.payouts).toMatchObject([
      { dateKey: "2026-12-18", kind: "interest", gross: 390.41, tds: 0, net: 390.41, reportedPaid: true },
    ]);
    const sold = bonds.find((b) => b.isin === "INE389Z07112")!;
    expect(sold).toMatchObject({
      buyDate: "2026-12-01",
      invested: 19998.94,
      sellDate: "2026-12-10",
      name: "Profectus Capital Private Limited",
    });
    expect(sold.payouts?.[0]).toMatchObject({ kind: "principal", gross: 20039.44 });
  });

  it("uses holdings for maturity and cashflow returns for the purchase", () => {
    const holdings = [
      ["Stable Bonds"],
      ["HOLDINGS REPORT"],
      ["ISIN", "Security Name", "Maturity", "Current Balance (Units)", "Total Invested (INR)"],
      ["INE14H407165", "Finnable Credit Private Limited Apr'29", "Apr 29, 2029", "3", "30020.15"],
    ];
    const returns = [
      ["Stable Bonds"],
      ["BOND CASHFLOW REPORT"],
      ["ISIN", "INE14H407165"],
      ["Bond", "Finnable Credit Private Limited Apr'29"],
      ["Issuer", "Finnable Credit Private Limited"],
      ["CASHFLOW TIMELINE"],
      ["Date", "Transaction", "Amount (INR)"],
      ["46351.0", "Purchase", "-30020.15"],
    ];
    const [bond] = parseBondReports([[holdings, returns]]);
    expect(bond).toMatchObject({
      buyDate: "2026-11-25",
      invested: 30020.15,
      units: 3,
      maturityDate: "2029-04-29",
      price: 10006.716666666667,
    });
    expect("skipped" in toInvestmentPlan(bond!, { digits: 2 })).toBe(false);
  });

  it("keeps the TDS when two reports contain the same interest payout", () => {
    const returns = [
      ["Stable Bonds"],
      ["BOND CASHFLOW REPORT"],
      ["ISIN", "INE583D07653"],
      ["Bond", "UGRO Capital Limited Apr'27"],
      ["CASHFLOW TIMELINE"],
      ["Date", "Transaction", "Amount (INR)"],
      ["46374.0", "Interest received", "390.41"],
    ];
    const bonds = parseStableReports([[reportRows, returns]]);
    const bond = bonds.find((b) => b.isin === "INE583D07653")!;
    const interest = bond.payouts.filter((p) => p.kind === "interest");
    expect(interest).toHaveLength(1);
    expect(interest[0]).toMatchObject({ gross: 390.41, tds: 39.04 });
  });
});

describe("Wint master report", () => {
  it("reads holdings, upcoming cashflow and the sell report together", () => {
    const book = [
      [
        ["CONSOLIDATED INVESTMENT REPORT WINT WEALTH"],
        ["Bond Name", "ISIN", "No. Of Units", "Invested Amount", "Face Value", "Date of Investment", "Maturity Date", "XIRR", "Frequency of Interest Payment"],
        ["Muthoot Fincorp", "INE549K07JC1", "1", "996.54", "1000", "01/12/2026", "24/09/2029", "11.25%", "Monthly"],
      ],
      [
        ["CONSOLIDATED SELL REPORT WINT WEALTH"],
        ["Date", "ISIN", "Bond Name", "No of Units", "Sold Amount"],
        ["17/12/2026", "INE549K07JC1", "Muthoot Fincorp", "1", "1000.82"],
      ],
      [
        ["Wint Wealth"],
        ["Upcoming Cashflow Statement"],
        ["Name Of Bond", "ISIN", "Date", "Amount in Bank", "Principal Repaid", "Interest Paid (After TDS deduction)", "Interest Paid (Before TDS deduction)", "TDS", "Sell Value", "Transactiontype"],
        ["Muthoot Fincorp", "INE549K07JC1", "30-12-2026", "73.97", "", "73.97", "82.19", "8.22", "", "INTEREST"],
      ],
    ];
    const [bond] = parseBondReports([book]);
    expect(bond).toMatchObject({
      isin: "INE549K07JC1",
      platform: "Wint Wealth",
      buyDate: "2026-12-01",
      invested: 996.54,
      maturityDate: "2029-09-24",
      sellDate: "2026-12-17",
    });
    expect(bond?.payouts).toMatchObject([
      { dateKey: "2026-12-17", kind: "principal", gross: 1000.82, tds: 0, net: 1000.82, reportedPaid: true, sale: true },
      { dateKey: "2026-12-30", kind: "interest", gross: 82.19, tds: 8.22, net: 73.97, reportedPaid: false },
    ]);
  });
});
