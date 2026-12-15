/** @jest-environment node */
import { createTestDb, makeAccounts } from "@/db/test-helpers";
import { listAccountsWithBalances } from "@/db/repos/accounts";
import { getSetting, setSetting } from "@/db/repos/settings";
import { transactions } from "@/db/schema";
import { applyBalanceCheck } from "./check-balances-model";

const now = new Date(2026, 11, 15, 12).getTime();

describe("check account balances", () => {
  it("corrects each account in its own currency, including zero and negative balances", () => {
    const db = createTestDb();
    const { cash, bank, usd } = makeAccounts(db);
    expect(applyBalanceCheck(db, { [cash.id]: "0", [bank.id]: "-50.25", [usd.id]: "1020.75" }, now)).toBe(3);
    const balances = new Map(listAccountsWithBalances(db).map((account) => [account.id, account.balance]));
    expect(balances.get(cash.id)).toBe(0);
    expect(balances.get(bank.id)).toBe(-5025);
    expect(balances.get(usd.id)).toBe(102075);
    const entries = db.select().from(transactions).all();
    expect(entries).toHaveLength(3);
    expect(entries.find((entry) => entry.accountId === cash.id)).toMatchObject({ title: "Cash spent", kind: "expense", amount: 100000, currency: "INR", noFunding: true });
    expect(entries.find((entry) => entry.accountId === usd.id)).toMatchObject({ title: "Balance correction", kind: "income", amount: 2075, currency: "USD" });
    expect(getSetting(db, "balance_checked_at")).toBe(now);
  });

  it("leaves blank and matching accounts unchanged and cannot apply the same correction twice", () => {
    const db = createTestDb();
    const { cash, bank } = makeAccounts(db);
    const values = { [cash.id]: "900", [bank.id]: " " };
    expect(applyBalanceCheck(db, values, now)).toBe(1);
    expect(applyBalanceCheck(db, values, now + 1)).toBe(0);
    expect(db.select().from(transactions).all()).toHaveLength(1);
    expect(listAccountsWithBalances(db).find((account) => account.id === bank.id)?.balance).toBe(5000000);
  });

  it("rolls back all adjustments and the checked date when any balance is invalid", () => {
    const db = createTestDb();
    const { cash, bank } = makeAccounts(db);
    expect(() => applyBalanceCheck(db, { [cash.id]: "900", [bank.id]: "oops" }, now)).toThrow("Invalid balance");
    expect(db.select().from(transactions).all()).toEqual([]);
    expect(listAccountsWithBalances(db).find((account) => account.id === cash.id)?.balance).toBe(100000);
    expect(getSetting(db, "balance_checked_at")).toBeNull();
  });

  it("does not top up a funded account from the main account", () => {
    const db = createTestDb();
    const { cash, bank } = makeAccounts(db);
    setSetting(db, "funding_main_account_id", bank.id);
    setSetting(db, "funded_accounts", [cash.id]);
    expect(applyBalanceCheck(db, { [cash.id]: "500" }, now)).toBe(1);
    expect(db.select().from(transactions).all()).toHaveLength(1);
    expect(listAccountsWithBalances(db).find((account) => account.id === bank.id)?.balance).toBe(5000000);
  });
});
