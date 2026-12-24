/** @jest-environment node */
import { eq } from "drizzle-orm";

import { transactions } from "../schema";
import { createTestDb, makeAccounts, at } from "../test-helpers";
import { deleteAccount, getAccountBalance } from "./accounts";
import { exportBackup, restoreBackup } from "./backup";
import {
  addPayout,
  createInvestment,
  deleteInvestment,
  deletePayout,
  getInvestmentDetail,
  listAllInvestments,
  listInvestments,
  listSchedule,
  postDueInterest,
  saveImportedBonds,
  setSchedule,
  updateInvestment,
  updatePayout,
  type InvestmentInput,
} from "./investments";
import { getSetting, setSetting } from "./settings";
import { deleteTransaction } from "./transactions";

const FD: InvestmentInput = {
  name: "SBI FD",
  type: "fd",
  amount: 10_000_000,
  rate: 7.1,
  payout: "quarterly",
  buyDate: "2026-04-10",
  maturityDate: "2027-04-10",
};

function setup() {
  const db = createTestDb();
  setSetting(db, "display_currency", "INR");
  const { bank, cash } = makeAccounts(db);
  return { db, bank, cash };
}

const holdingBalance = (db: ReturnType<typeof createTestDb>) =>
  getAccountBalance(db, getSetting(db, "investments_account_id") ?? "");

const entries = (db: ReturnType<typeof createTestDb>) =>
  db.select().from(transactions).all();

it("imports a batch of bond updates and rolls back if any bond cannot be saved", () => {
  const { db } = setup();
  const input = { ...FD, type: "bond", name: "Example bond" } as const;
  const original = createInvestment(db, input);
  const update = {
    id: original.id,
    input: { ...input, name: "Updated bond" },
    schedule: [{ kind: "interest", dateKey: "2026-07-10", amount: 1_000 }],
    received: [{ kind: "interest", dateKey: "2026-07-10", gross: 1_000, tds: 100 }],
  } satisfies Parameters<typeof saveImportedBonds>[1][number];
  const newBond = { input: { ...input, name: "Second bond" }, schedule: [], received: [] };
  expect(() => saveImportedBonds(db, [update, { ...newBond, input: { ...newBond.input, amount: 0 } }])).toThrow();
  expect(listAllInvestments(db).map((bond) => bond.name)).toEqual(["Example bond"]);
  expect(listSchedule(db, original.id)).toHaveLength(0);

  saveImportedBonds(db, [update, newBond]);
  saveImportedBonds(db, [update]);
  expect(listAllInvestments(db).map((bond) => bond.name).sort()).toEqual(["Second bond", "Updated bond"]);
  expect(listSchedule(db, original.id)).toHaveLength(1);
  expect(getInvestmentDetail(db, original.id, "2026-07-11")?.payouts).toMatchObject([
    { gross: 1_000, tds: 100, accountId: null },
  ]);
});

it("does not import a payout again when the bank paid it early or slightly off", () => {
  const { db, bank } = setup();
  const input = { ...FD, type: "bond", name: "Example bond" } as const;
  const bond = createInvestment(db, input);
  addPayout(db, bond.id, { kind: "interest", dateKey: "2026-07-09", gross: 1_010, tds: 101, accountId: bank.id });
  const report = (dateKey: string) => ({ id: bond.id, input, schedule: [], received: [{ kind: "interest" as const, dateKey, gross: 1_000, tds: 100 }] });
  saveImportedBonds(db, [report("2026-07-10")]);
  expect(getInvestmentDetail(db, bond.id, "2026-08-20")?.payouts).toMatchObject([{ gross: 1_010, accountId: bank.id }]);
  saveImportedBonds(db, [report("2026-08-10")]);
  expect(getInvestmentDetail(db, bond.id, "2026-08-20")?.payouts).toHaveLength(2);
});

describe("investments ledger", () => {
  it("moves the money from the bank into the Investments account", () => {
    const { db, bank } = setup();
    createInvestment(db, { ...FD, fromAccountId: bank.id });
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 10_000_000);
    expect(holdingBalance(db)).toBe(10_000_000);
    expect(entries(db)).toHaveLength(1);
  });

  it("counts money invested before tracking without touching other accounts", () => {
    const { db, bank } = setup();
    createInvestment(db, FD);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000);
    expect(holdingBalance(db)).toBe(10_000_000);
    expect(entries(db)).toHaveLength(0);
  });

  it("posts interest net of tax withheld as income", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    addPayout(db, inv.id, {
      kind: "interest",
      dateKey: "2026-07-10",
      gross: 177_000,
      tds: 17_700,
      accountId: bank.id,
    });
    const income = entries(db).find((t) => t.kind === "income");
    expect(income?.amount).toBe(159_300);
    expect(income?.title).toBe("Interest, SBI FD");
    expect(holdingBalance(db)).toBe(10_000_000);
  });

  it("closes on maturity and empties the Investments account", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    addPayout(db, inv.id, {
      kind: "maturity",
      dateKey: "2027-04-10",
      gross: 10_000_000,
      accountId: bank.id,
    });
    const detail = getInvestmentDetail(db, inv.id, "2027-04-11");
    expect(detail?.investment.closedOn).toBe("2027-04-10");
    expect(detail?.status).toBe("closed");
    expect(holdingBalance(db)).toBe(0);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000);
  });

  it("books a bond's discount as a gain when it closes", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD,
      name: "NHAI bond",
      type: "bond",
      listed: true,
      amount: 9_800_000,
      fromAccountId: bank.id,
    });
    addPayout(db, inv.id, {
      kind: "maturity",
      dateKey: "2027-04-10",
      gross: 10_000_000,
      accountId: bank.id,
    });
    expect(holdingBalance(db)).toBe(0);
    const detail = getInvestmentDetail(db, inv.id, "2027-05-01");
    expect(detail?.gain).toBe(200_000);
    const gain = entries(db).find((t) => t.kind === "income");
    expect(gain?.title).toBe("Gain, NHAI bond");
    expect(gain?.amount).toBe(200_000);
  });

  it("keeps money that came back outside the accounts out of balances", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    addPayout(db, inv.id, {
      kind: "principal",
      dateKey: "2026-10-10",
      gross: 4_000_000,
      accountId: null,
    });
    expect(holdingBalance(db)).toBe(6_000_000);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 10_000_000);
  });

  it("rewrites its entries on edit and removes them on delete", () => {
    const { db, bank, cash } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    const payout = addPayout(db, inv.id, {
      kind: "interest",
      dateKey: "2026-07-10",
      gross: 177_000,
      accountId: bank.id,
    });
    updateInvestment(db, inv.id, {
      ...FD,
      amount: 20_000_000,
      fromAccountId: cash.id,
    });
    updatePayout(db, payout.id, {
      kind: "interest",
      dateKey: "2026-07-10",
      gross: 200_000,
      accountId: cash.id,
    });
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000);
    expect(getAccountBalance(db, cash.id)).toBe(100_000 - 20_000_000 + 200_000);
    expect(entries(db)).toHaveLength(2);

    deletePayout(db, payout.id);
    expect(entries(db)).toHaveLength(1);
    deleteInvestment(db, inv.id);
    expect(entries(db)).toHaveLength(0);
    expect(holdingBalance(db)).toBe(0);
    expect(getAccountBalance(db, cash.id)).toBe(100_000);
  });

  it("keeps the Investments balance right when an entry is deleted from Activity", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    const buyId = getInvestmentDetail(db, inv.id, "2026-05-01")?.investment
      .buyTransactionId;
    deleteTransaction(db, buyId ?? "");
    addPayout(db, inv.id, {
      kind: "interest",
      dateKey: "2026-07-10",
      gross: 1_000,
    });
    expect(holdingBalance(db)).toBe(10_000_000);
  });

  it("follows an account that is deleted into another", () => {
    const { db, bank, cash } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: cash.id });
    deleteAccount(db, cash.id, bank.id);
    const moved = getInvestmentDetail(db, inv.id, "2026-05-01")?.investment;
    expect(moved?.fromAccountId).toBe(bank.id);
    updateInvestment(db, inv.id, {
      ...FD,
      fromAccountId: moved?.fromAccountId,
    });
    const buy = db
      .select()
      .from(transactions)
      .where(eq(transactions.kind, "transfer"))
      .get();
    expect(buy?.accountId).toBe(bank.id);
  });

  it("rejects tax on principal and tax above the amount", () => {
    const { db } = setup();
    const inv = createInvestment(db, FD);
    expect(() =>
      addPayout(db, inv.id, {
        kind: "maturity",
        dateKey: "2027-04-10",
        gross: 100,
        tds: 10,
      }),
    ).toThrow();
    expect(() =>
      addPayout(db, inv.id, {
        kind: "interest",
        dateKey: "2027-04-10",
        gross: 100,
        tds: 100,
      }),
    ).toThrow();
  });

  it("lists open investments by maturity, then closed ones", () => {
    const { db } = setup();
    createInvestment(db, { ...FD, name: "Late", maturityDate: "2029-01-01" });
    createInvestment(db, { ...FD, name: "No date", maturityDate: null });
    createInvestment(db, { ...FD, name: "Soon", maturityDate: "2026-12-01" });
    createInvestment(db, {
      ...FD,
      name: "Done",
      maturityDate: "2026-06-01",
      closedOn: "2026-06-01",
    });
    expect(
      listInvestments(db, "2026-11-22").map((s) => s.investment.name),
    ).toEqual(["Soon", "Late", "No date", "Done"]);
  });

  it("survives a backup and restore", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, { ...FD, fromAccountId: bank.id });
    addPayout(db, inv.id, {
      kind: "interest",
      dateKey: "2026-07-10",
      gross: 177_000,
      accountId: bank.id,
    });
    const backup = exportBackup(db, { now: 1, appVersion: "test" });
    const fresh = createTestDb();
    restoreBackup(fresh, backup);
    const detail = getInvestmentDetail(fresh, inv.id, "2026-08-01");
    expect(detail?.payouts).toHaveLength(1);
    expect(detail?.totals.interest).toBe(177_000);
  });

  it("keeps an entered schedule until it is cleared or the investment goes", () => {
    const { db } = setup();
    const inv = createInvestment(db, {
      ...FD,
      type: "bond",
      firstPayoutDate: "2026-05-01",
      couponAmount: 18_384,
      redemptionAmount: 10_100_000,
    });
    setSchedule(db, inv.id, [
      { dateKey: "2026-05-01", kind: "interest", amount: 18_384 },
      { dateKey: "2026-06-01", kind: "interest", amount: 16_604 },
    ]);
    expect(listSchedule(db, inv.id).map((r) => r.amount)).toEqual([18_384, 16_604]);
    setSchedule(db, inv.id, [{ dateKey: "2026-05-01", kind: "interest", amount: 1 }]);
    expect(listSchedule(db, inv.id)).toHaveLength(1);
    deleteInvestment(db, inv.id);
    expect(listSchedule(db)).toHaveLength(0);
  });

  it("rejects a first payout before the purchase", () => {
    const { db } = setup();
    expect(() =>
      createInvestment(db, { ...FD, firstPayoutDate: "2026-04-01" }),
    ).toThrow();
  });

  it("auto-credits stated coupons once, net of withholding", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD,
      name: "NHAI bond",
      type: "bond",
      payout: "quarterly",
      buyDate: "2026-04-10",
      maturityDate: "2027-04-10",
      firstPayoutDate: "2026-07-10",
      couponAmount: 180_000,
      fromAccountId: bank.id,
      autoAccountId: bank.id,
      autoFrom: "2026-07-01",
      withholdingPercent: 10,
    }, at("2026-07-15"));
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 10_000_000 + 162_000);
    expect(inv.autoFrom).toBe("2026-07-11");

    expect(postDueInterest(db, "2026-07-15", at("2026-07-15"))).toBe(0);
    expect(postDueInterest(db, "2026-10-15", at("2026-10-15"))).toBe(1);

    const detail = getInvestmentDetail(db, inv.id, "2026-10-15");
    expect(detail?.payouts).toHaveLength(2);
    expect(detail?.payouts.every((p) => p.automatic && p.tds === 18_000)).toBe(true);
    expect(detail?.totals.interest).toBe(360_000);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 10_000_000 + 324_000);
  });

  it("adds interest due on a weekend only on the next working day", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD, type: "bond", payout: "quarterly", buyDate: "2026-04-11", maturityDate: "2027-04-11",
      firstPayoutDate: "2026-07-11", couponAmount: 180_000, fromAccountId: bank.id,
      autoAccountId: bank.id, autoFrom: "2026-07-01",
    }, at("2026-07-01"));
    expect(postDueInterest(db, "2026-07-12", at("2026-07-12"))).toBe(0);
    expect(postDueInterest(db, "2026-07-13", at("2026-07-13"))).toBe(1);
    expect(postDueInterest(db, "2026-07-14", at("2026-07-14"))).toBe(0);
    expect(getInvestmentDetail(db, inv.id, "2026-07-14")?.payouts).toMatchObject([{ dateKey: "2026-07-13", gross: 180_000 }]);
  });

  it("does not repost an automatic payout deleted from Activity", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD,
      type: "bond",
      payout: "quarterly",
      firstPayoutDate: "2026-07-10",
      couponAmount: 180_000,
      fromAccountId: bank.id,
      autoAccountId: bank.id,
      autoFrom: "2026-07-01",
    }, at("2026-07-15"));
    const auto = getInvestmentDetail(db, inv.id, "2026-07-15")?.payouts[0];
    expect(auto?.automatic).toBe(true);
    deletePayout(db, auto?.id ?? "");
    expect(postDueInterest(db, "2026-07-15", at("2026-07-15"))).toBe(0);
    expect(getInvestmentDetail(db, inv.id, "2026-07-15")?.payouts).toHaveLength(0);
  });

  it("auto-credits only stated coupons, not a calculated yield", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD,
      name: "Yield only",
      type: "bond",
      rate: 7.2,
      payout: "quarterly",
      firstPayoutDate: "2026-07-10",
      fromAccountId: bank.id,
      autoAccountId: bank.id,
      autoFrom: "2026-04-10",
    }, at("2026-12-18"));
    expect(postDueInterest(db, "2026-12-18", at("2026-12-18"))).toBe(0);
    expect(getInvestmentDetail(db, inv.id, "2026-12-18")?.payouts).toHaveLength(0);
    expect(entries(db)).toHaveLength(1);
  });

  it("splits interest out of a sale and credits the account once", () => {
    const { db, bank } = setup();
    const inv = createInvestment(db, {
      ...FD,
      name: "NHAI bond",
      type: "bond",
      listed: true,
      amount: 9_800_000,
      rate: 7.2,
      payout: "yearly",
      fromAccountId: bank.id,
    });
    const sale = addPayout(db, inv.id, {
      kind: "sale",
      dateKey: "2026-08-01",
      gross: 10_050_000,
      includedInterest: 150_000,
      accountId: bank.id,
    });
    expect(sale.gross).toBe(9_900_000);
    let detail = getInvestmentDetail(db, inv.id, "2026-08-02");
    expect(detail?.payouts).toHaveLength(2);
    const interest = detail?.payouts.find((p) => p.saleId === sale.id);
    expect(interest?.kind).toBe("interest");
    expect(interest?.gross).toBe(150_000);
    expect(detail?.gain).toBe(100_000);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 9_800_000 + 10_050_000);
    expect(holdingBalance(db)).toBe(0);

    updatePayout(db, sale.id, {
      kind: "sale",
      dateKey: "2026-08-01",
      gross: 10_200_000,
      includedInterest: 200_000,
      accountId: bank.id,
    });
    detail = getInvestmentDetail(db, inv.id, "2026-08-02");
    expect(detail?.payouts).toHaveLength(2);
    expect(detail?.totals.interest).toBe(200_000);
    expect(detail?.gain).toBe(200_000);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 9_800_000 + 10_200_000);
    expect(holdingBalance(db)).toBe(0);

    deletePayout(db, sale.id);
    detail = getInvestmentDetail(db, inv.id, "2026-08-02");
    expect(detail?.payouts).toHaveLength(0);
    expect(detail?.investment.closedOn).toBeNull();
    expect(holdingBalance(db)).toBe(9_800_000);
    expect(getAccountBalance(db, bank.id)).toBe(5_000_000 - 9_800_000);
  });
});
