import { diffDays, type DateKey } from "@pennyfield/dates";
import type { InvestmentRow, PayoutRow } from "@/db/schema";
import { expectedFlows, type ExpectedFlow, type PlannedInvestment } from "./returns";

export function hasCoupon(inv: PlannedInvestment) {
  return inv.schedule?.length
    ? inv.schedule.some((f) => f.kind === "interest")
    : !!inv.couponAmount;
}

export function autoCredit(inv: PlannedInvestment, flow: ExpectedFlow) {
  return flow.kind === "interest" && !inv.closedOn && inv.autoAccountId &&
    inv.autoFrom && flow.dateKey >= inv.autoFrom && hasCoupon(inv)
    ? inv.autoAccountId : null;
}

export const withholding = (amount: number, percent: number) =>
  Math.min(amount - 1, Math.round(amount * percent / 100));

/** Combine issuer rows for one day before matching payments, including holiday shifts. */
export function pendingFlows(
  inv: PlannedInvestment,
  payouts: readonly PayoutRow[],
): ExpectedFlow[] {
  if (inv.closedOn) return [];
  const flows: ExpectedFlow[] = [];
  for (const f of expectedFlows(inv)) {
    if (f.dateKey < inv.buyDate || f.amount <= 0) continue;
    const last = flows.at(-1);
    if (last && last.dateKey === f.dateKey && last.kind === f.kind)
      last.amount += f.amount;
    else flows.push({ dateKey: f.dateKey, kind: f.kind, amount: f.amount });
  }
  const interest = flows.filter((f) => f.kind === "interest");
  const principal = flows.filter((f) => f.kind === "principal");
  for (const p of payouts) {
    if (p.kind !== "interest") {
      let remaining = p.gross;
      for (const f of principal) {
        const part = Math.min(f.amount, remaining);
        f.amount -= part;
        remaining -= part;
        if (!remaining) break;
      }
      continue;
    }
    const exact = interest.find((f) => f.dateKey === p.dateKey);
    const match = exact ?? interest.find((f) =>
      f.amount === p.gross && Math.abs(diffDays(f.dateKey, p.dateKey)) <= 7,
    );
    if (match) match.amount = 0;
  }
  return flows.filter((f) => f.amount > 0);
}

/** Indicative only. Prorate the current coupon, never roll missed coupons into a sale. */
export function saleInterest(
  inv: InvestmentRow,
  flows: readonly ExpectedFlow[],
  payouts: readonly PayoutRow[],
  settlement: DateKey,
): number {
  let start = inv.buyDate;
  let carried = inv.accruedAtBuy ?? 0;
  for (const flow of flows) {
    if (flow.kind !== "interest" || flow.dateKey <= inv.buyDate) continue;
    if (flow.dateKey < settlement) {
      start = flow.dateKey;
      carried = 0;
      continue;
    }
    if (settlement <= start || payouts.some((p) =>
      p.kind === "interest" && !p.saleId && p.dateKey > start && p.dateKey <= settlement &&
      (p.dateKey === flow.dateKey ||
        (p.gross === flow.amount && Math.abs(diffDays(flow.dateKey, p.dateKey)) <= 7)),
    )) return 0;
    const fraction = diffDays(start, settlement) / diffDays(start, flow.dateKey);
    return Math.max(0, Math.round(carried + (flow.amount - carried) * fraction));
  }
  return 0;
}
