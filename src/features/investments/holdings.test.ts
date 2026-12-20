import type { InvestmentSummary } from "@/db/repos/investments";
import type { InvestmentRow } from "@/db/schema";

import {
  filterHoldings,
  groupHoldings,
  matchesQuery,
  nextPayments,
  NO_PLATFORM,
  platformBreakdown,
  termProgress,
  typeBreakdown,
  weightedRate,
} from "./holdings";

function holding(patch: Partial<InvestmentRow>): InvestmentSummary {
  return {
    investment: {
      id: "i1",
      name: "X",
      type: "bond",
      issuer: "",
      platform: "",
      reference: "",
      rating: "",
      listed: true,
      amount: 100_000,
      currency: "INR",
      rate: null,
      payout: "monthly",
      buyDate: "2026-01-01",
      maturityDate: null,
      closedOn: null,
      fromAccountId: null,
      autoAccountId: null,
      autoFrom: null,
      withholdingPercent: 0,
      buyTransactionId: null,
      closeTransactionId: null,
      firstPayoutDate: null,
      couponAmount: null,
      redemptionAmount: null,
      units: null,
      faceValue: null,
      cleanPrice: null,
      accruedAtBuy: null,
      note: "",
      createdAt: 0,
      updatedAt: 0,
      ...patch,
    },
    totals: { interest: 0, tds: 0, principalBack: 0 },
    gain: null,
    status: "open",
  };
}

const ugroA = holding({
  id: "a",
  name: "UGRO Capital Limited",
  issuer: "UGRO Capital",
  platform: "Wint Wealth",
  amount: 30_000_00,
  rate: 9,
  maturityDate: "2028-03-01",
  reference: "INE583D07554",
});
const ugroB = holding({
  id: "b",
  name: "UGRO Capital Limited",
  issuer: "UGRO Capital",
  platform: "Wint Wealth",
  amount: 26_000_00,
  rate: 9.5,
  maturityDate: "2027-06-01",
});
const shriram = holding({
  id: "c",
  name: "Shri Ram",
  type: "fd",
  platform: "Stable Money",
  amount: 50_000_00,
  rate: 6.79,
  maturityDate: "2027-11-01",
});
const loose = holding({ id: "d", name: "Credit Wise", amount: 10_000_00, rate: 10.5 });
const all = [ugroA, ugroB, shriram, loose];

describe("matchesQuery", () => {
  it("matches every word across name, platform and reference", () => {
    expect(matchesQuery(ugroA, "ugro wint")).toBe(true);
    expect(matchesQuery(ugroA, "ine583")).toBe(true);
    expect(matchesQuery(ugroA, "ugro stable")).toBe(false);
    expect(matchesQuery(ugroA, "  ")).toBe(true);
  });
});

describe("filterHoldings", () => {
  const none = { query: "", types: [], platform: null, maturesBy: null };

  it("narrows by type, platform and maturity", () => {
    expect(filterHoldings(all, { ...none, types: ["fd"] })).toEqual([shriram]);
    expect(filterHoldings(all, { ...none, platform: NO_PLATFORM })).toEqual([loose]);
    expect(filterHoldings(all, { ...none, maturesBy: "2027-12-31" })).toEqual([ugroB, shriram]);
  });
});

describe("weightedRate", () => {
  it("weights by amount and skips holdings without a rate", () => {
    expect(weightedRate([ugroA, ugroB])).toBeCloseTo((30 * 9 + 26 * 9.5) / 56);
    expect(weightedRate([holding({ rate: null })])).toBeNull();
  });
});

describe("groupHoldings", () => {
  it("puts buys of one issuer together, soonest maturity first", () => {
    const groups = groupHoldings(all);
    const ugro = groups.find((g) => g.lots.length === 2)!;
    expect(ugro.lots.map((s) => s.investment.id)).toEqual(["b", "a"]);
    expect(ugro.amount).toBe(56_000_00);
    expect(groups.map((g) => g.lots[0]!.investment.id)).toEqual(["b", "c", "d"]);
  });

  it("sorts by amount or rate when asked", () => {
    expect(groupHoldings(all, "amount").map((g) => g.amount)).toEqual([
      56_000_00, 50_000_00, 10_000_00,
    ]);
    expect(groupHoldings(all, "rate")[0]!.lots[0]!.investment.id).toBe("d");
  });
});

describe("breakdowns", () => {
  it("splits money by platform, largest first, with shares", () => {
    const rows = platformBreakdown(all);
    expect(rows.map((r) => r.key)).toEqual(["Wint Wealth", "Stable Money", NO_PLATFORM]);
    expect(rows[0]!.count).toBe(2);
    expect(rows.reduce((n, r) => n + r.share, 0)).toBeCloseTo(1);
  });

  it("splits money by type", () => {
    expect(typeBreakdown(all).map((r) => [r.key, r.amount])).toEqual([
      ["bond", 66_000_00],
      ["fd", 50_000_00],
    ]);
  });
});

describe("termProgress", () => {
  it("is the part of the term gone, clamped", () => {
    expect(termProgress({ buyDate: "2026-01-01", maturityDate: "2027-01-01" }, "2026-07-02")).toBeCloseTo(0.5, 1);
    expect(termProgress({ buyDate: "2026-01-01", maturityDate: "2027-01-01" }, "2028-01-01")).toBe(1);
    expect(termProgress({ buyDate: "2026-01-01", maturityDate: null }, "2026-06-01")).toBeNull();
  });
});

describe("nextPayments", () => {
  it("takes the first unpaid payment after today and adds same-day ones", () => {
    const next = nextPayments(
      [
        { investmentId: "a", dateKey: "2026-12-01", amount: 5, kind: "interest" },
        { investmentId: "a", dateKey: "2027-01-05", amount: 280, kind: "interest", payoutId: "p" },
        { investmentId: "a", dateKey: "2027-01-26", amount: 280, kind: "interest" },
        { investmentId: "a", dateKey: "2027-01-26", amount: 1000, kind: "principal" },
        { investmentId: "a", dateKey: "2027-02-26", amount: 270, kind: "interest" },
      ],
      "2026-12-20",
    );
    expect(next.get("a")).toEqual({ dateKey: "2027-01-26", amount: 1280, principal: true });
  });
});
