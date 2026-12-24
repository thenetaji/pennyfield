import type { PayoutRow } from "@/db/schema";
import { pendingFlows } from "./payouts";
import type { PlannedInvestment } from "./returns";
import { isWorkingDay, paymentDay } from "./working-days";

const bond = (schedule: { dateKey: string; amount: number }[], type = "bond") =>
  ({ type, currency: "INR", buyDate: "2026-11-25", maturityDate: null, closedOn: null, amount: 100_000,
    schedule: schedule.map((s) => ({ ...s, kind: "interest" })) }) as unknown as PlannedInvestment;
const paid = (dateKey: string, gross: number) => ({ kind: "interest", dateKey, gross, tds: 0 }) as PayoutRow;

it("moves interest forward and principal back to a working day", () => {
  expect(paymentDay("2026-12-25", "interest")).toBe("2026-12-28"); // Friday holiday, then a weekend
  expect(paymentDay("2026-12-26", "interest")).toBe("2026-12-28");
  expect(paymentDay("2027-01-24", "interest")).toBe("2027-01-25"); // Sunday
  expect(paymentDay("2026-12-26", "principal")).toBe("2026-12-24");
  expect(paymentDay("2027-01-26", "interest")).toBe("2027-01-27");
  expect(paymentDay("2027-03-26", "interest")).toBe("2027-03-29");
  expect(paymentDay("2026-12-30", "interest")).toBe("2026-12-30");
  expect(isWorkingDay("2028-08-15")).toBe(false);
});

it("expects bonds on working days and bank deposits on the day", () => {
  const rows = [{ dateKey: "2026-12-26", amount: 20_000 }];
  expect(pendingFlows(bond(rows), [])).toMatchObject([{ dateKey: "2026-12-26", payOn: "2026-12-28" }]);
  expect(pendingFlows(bond(rows, "fd"), [])).toMatchObject([{ payOn: "2026-12-26" }]);
});

it("matches one early payment a little off the schedule to one coupon", () => {
  const rows = [{ dateKey: "2026-12-18", amount: 39_041 }, { dateKey: "2027-01-18", amount: 40_342 }];
  expect(pendingFlows(bond(rows), [paid("2026-12-17", 39_100)]).map((f) => f.dateKey)).toEqual(["2027-01-18"]);
  expect(pendingFlows(bond(rows), [paid("2026-12-17", 20_000)])).toHaveLength(2);
});

it("matches a corrected amount on the shifted day", () => {
  const rows = [{ dateKey: "2026-12-26", amount: 20_000 }];
  expect(pendingFlows(bond(rows), [paid("2026-12-28", 9_000)])).toEqual([]);
});
