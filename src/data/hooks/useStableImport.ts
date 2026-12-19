import { useCallback } from "react";

import { useActions } from "@/data/actions";
import { useDb } from "@/db/context";
import { investmentCurrency, listAllInvestments, type PayoutInput, type ScheduleInput } from "@/db/repos/investments";
import { parseBondReports, toInvestmentPlan, type StableBond } from "@/lib/investments/stable-import";
import { minorDigits } from "@pennyfield/money";
import { toDateKey } from "@pennyfield/dates";

export interface StableImportResult {
  create: number;
  update: number;
  skipped: string[];
  /** Hand-added rows that look like copies of bonds this import brought in. */
  copies: { id: string; name: string; amount: number }[];
  /** Bonds with no maturity, when the holdings report was not picked. */
  noMaturity: number;
}

const firstWord = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().split(/\s+/)[0] ?? "";

export function prepareBondImport(
  bonds: StableBond[],
  rows: ReturnType<typeof listAllInvestments>,
  currency: string,
) {
  const digits = minorDigits(currency);
  const scale = 10 ** digits;
  const today = toDateKey(Date.now());
  const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const claimed = new Set<string>();
  const skipped: string[] = [];
  const ready = bonds.flatMap((bond) => {
    const fromReport = toInvestmentPlan(bond, { digits });
    const candidates = rows.filter((row) => row.type === "bond" && !claimed.has(row.id));
    const match = candidates.find((row) => row.platform === bond.platform && row.reference.toUpperCase() === bond.isin)
      ?? candidates.find((row) => !row.platform && row.reference.toUpperCase() === bond.isin)
      ?? ("input" in fromReport ? candidates.find((row) =>
        !row.platform && !row.reference && row.buyDate === fromReport.input.buyDate &&
        row.amount === fromReport.input.amount && norm(row.name) === norm(bond.name),
      ) : undefined);
    if ("skipped" in fromReport && !match) {
      skipped.push(bond.isin);
      return [];
    }

    // Supplemental reports can update a saved position without supplying a new purchase.
    const reportPurchase = "input" in fromReport ? fromReport.input : undefined;
    // A fiscal year or capital gains report may cover only some of the original purchase lots.
    const purchase = reportPurchase && (!match || reportPurchase.amount >= match.amount)
      ? reportPurchase : undefined;
    const input = {
      ...match,
      ...(purchase ?? match!),
      platform: bond.platform,
      reference: bond.isin,
      maturityDate: bond.maturityDate ?? match?.maturityDate ?? purchase?.maturityDate ?? null,
      name: purchase?.name === bond.isin || !purchase ? match?.name ?? bond.name : purchase.name,
      rate: bond.ytm !== undefined && bond.ytm >= 0 ? bond.ytm : match?.rate ?? null,
      units: purchase?.units ?? match?.units ?? bond.units ?? null,
      firstPayoutDate: purchase?.firstPayoutDate ?? match?.firstPayoutDate,
      couponAmount: match?.couponAmount,
      redemptionAmount: purchase?.redemptionAmount ?? match?.redemptionAmount,
      faceValue: purchase?.faceValue ?? match?.faceValue,
      cleanPrice: purchase?.cleanPrice ?? match?.cleanPrice,
      accruedAtBuy: purchase?.accruedAtBuy ?? match?.accruedAtBuy,
      note: match?.note,
      fromAccountId: match?.fromAccountId,
    };
    if (input.maturityDate && input.maturityDate < input.buyDate) input.maturityDate = null;
    const fullSale = !!input.units && (bond.soldUnits ?? 0) >= input.units;
    const flows = bond.payouts.filter((flow) =>
      flow.dateKey >= input.buyDate && Math.round(flow.gross * scale) > 0);
    const settledSaleDate = flows.filter((flow) =>
      flow.sale && flow.reportedPaid && flow.dateKey <= today).at(-1)?.dateKey;
    const scheduleByDay = new Map<string, ScheduleInput>();
    for (const { dateKey, kind, gross } of flows) {
      const key = `${dateKey}:${kind}`;
      const amount = Math.round(gross * scale) + (scheduleByDay.get(key)?.amount ?? 0);
      scheduleByDay.set(key, { dateKey, kind, amount });
    }
    const received = flows.flatMap((flow): PayoutInput[] => {
      if (!flow.reportedPaid || flow.dateKey > today) return [];
      const gross = Math.round(flow.gross * scale);
      const tds = Math.max(0, Math.round(flow.tds * scale));
      if (tds >= gross) return [];
      const kind = flow.kind === "interest" ? "interest"
        : flow.sale && fullSale && flow.dateKey === settledSaleDate ? "sale"
        : !flow.sale && flow.dateKey === input.maturityDate ? "maturity" : "principal";
      return [{ gross, tds, kind, dateKey: flow.dateKey }];
    });
    if (match) claimed.add(match.id);
    return [{ bond, match, input, schedule: [...scheduleByDay.values()], received }];
  });
  return { ready, skipped };
}

export function useStableImport(): (sheets: string[][][][]) => StableImportResult {
  const db = useDb();
  const actions = useActions();
  return useCallback(
    (sheets) => {
      const currency = investmentCurrency(db);
      if (currency !== "INR") throw new Error("Bond reports are in INR. Set Investments to INR before importing.");
      const rows = listAllInvestments(db);
      const { ready, skipped } = prepareBondImport(parseBondReports(sheets), rows, currency);
      const result: StableImportResult = { create: 0, update: 0, skipped, copies: [], noMaturity: 0 };
      db.transaction(() => {
        for (const { match, input, schedule, received } of ready) {
          actions.investments.saveImportedBond(match?.id, input, schedule, received);
          if (!input.maturityDate) result.noMaturity += 1;
          if (match) result.update += 1;
          else result.create += 1;
        }
      });
      const claimed = new Set(ready.map((item) => item.match?.id));
      const words = new Set(ready.map(({ input }) => `${input.type}:${firstWord(input.name)}`));
      result.copies = rows
        .filter((r) => !r.reference && !claimed.has(r.id) && r.closedOn === null)
        .filter((r) => words.has(`${r.type}:${firstWord(r.name)}`))
        .map((r) => ({ id: r.id, name: r.name, amount: r.amount }));
      return result;
    },
    [db, actions],
  );
}

/** Deletes hand-added copies; an imported twin with no account takes over the copy's account so balances stay put. */
export function useRemoveCopies(): (ids: readonly string[]) => void {
  const db = useDb();
  const actions = useActions();
  return useCallback(
    (ids) => {
      const rows = listAllInvestments(db);
      for (const id of ids) {
        const copy = rows.find((r) => r.id === id);
        if (!copy) continue;
        if (copy.fromAccountId) {
          const word = firstWord(copy.name);
          for (const twin of rows)
            if (twin.reference && !twin.fromAccountId && twin.type === copy.type && firstWord(twin.name) === word) {
              actions.investments.update(twin.id, { ...twin, fromAccountId: copy.fromAccountId });
              twin.fromAccountId = copy.fromAccountId;
            }
        }
        actions.investments.delete(id);
      }
    },
    [db, actions],
  );
}
