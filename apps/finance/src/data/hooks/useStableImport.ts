import { useCallback } from "react";

import { useActions } from "@/data/actions";
import { useDb } from "@/db/context";
import { investmentCurrency, listAllInvestments } from "@/db/repos/investments";
import { parseBondReports, toInvestmentPlan } from "@/lib/investments/stable-import";
import { minorDigits } from "@studio/money";

export interface StableImportResult {
  create: number;
  update: number;
  skipped: string[];
}

export function useStableImport(): (sheets: string[][][][]) => StableImportResult {
  const db = useDb();
  const actions = useActions();
  return useCallback(
    (sheets) => {
      const digits = minorDigits(investmentCurrency(db));
      const rows = listAllInvestments(db);
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      // Same platform and ISIN is the same holding; a hand-added row with that ISIN, or with the
      // same name, buy date and amount, is taken over instead of duplicated.
      const find = (platform: string, isin: string, name: string, buyDate: string, amount: number) =>
        rows.find((r) => r.platform === platform && r.reference.toUpperCase() === isin) ??
        rows.find((r) => !r.platform && r.reference.toUpperCase() === isin) ??
        rows.find(
          (r) =>
            !r.platform &&
            !r.reference &&
            r.buyDate === buyDate &&
            Math.abs(r.amount - amount) <= Math.max(100, amount * 0.01) &&
            norm(r.name) === norm(name),
        );
      const result: StableImportResult = { create: 0, update: 0, skipped: [] };
      const claimed = new Set<string>();
      for (const bond of parseBondReports(sheets)) {
        const plan = toInvestmentPlan(bond, { digits });
        if ("skipped" in plan) {
          result.skipped.push(`${bond.isin}: ${plan.skipped}`);
          continue;
        }
        const match = find(bond.platform, bond.isin, plan.input.name, plan.input.buyDate, plan.input.amount);
        const id = match && !claimed.has(match.id) ? match.id : undefined;
        if (id) {
          claimed.add(id);
          actions.investments.update(id, plan.input);
          actions.investments.setSchedule(id, plan.schedule);
          result.update += 1;
        } else {
          const row = actions.investments.create(plan.input);
          actions.investments.setSchedule(row.id, plan.schedule);
          result.create += 1;
        }
      }
      return result;
    },
    [db, actions],
  );
}
