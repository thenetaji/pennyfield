import { useCallback } from "react";

import { useActions } from "@/data/actions";
import { useDb } from "@/db/context";
import { investmentCurrency, listAllInvestments } from "@/db/repos/investments";
import { parseBondReports, toInvestmentPlan } from "@/lib/investments/stable-import";
import { minorDigits } from "@pennyfield/money";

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
      const result: StableImportResult = { create: 0, update: 0, skipped: [], copies: [], noMaturity: 0 };
      const imported: { id: string; word: string; type: string; hasAccount: boolean }[] = [];
      const claimed = new Set<string>();
      for (const bond of parseBondReports(sheets)) {
        const plan = toInvestmentPlan(bond, { digits });
        if ("skipped" in plan) {
          result.skipped.push(`${bond.isin}: ${plan.skipped}`);
          continue;
        }
        const match = find(bond.platform, bond.isin, plan.input.name, plan.input.buyDate, plan.input.amount);
        const id = match && !claimed.has(match.id) ? match.id : undefined;
        if (!plan.input.maturityDate) result.noMaturity += 1;
        if (id) {
          claimed.add(id);
          // Keep what only the person knows: the account the money came from and their note.
          actions.investments.update(id, {
            ...plan.input,
            fromAccountId: match?.fromAccountId ?? null,
            note: plan.input.note ?? match?.note ?? "",
          });
          imported.push({ id, word: firstWord(plan.input.name), type: plan.input.type, hasAccount: !!match?.fromAccountId });
          actions.investments.setSchedule(id, plan.schedule);
          result.update += 1;
        } else {
          const row = actions.investments.create(plan.input);
          imported.push({ id: row.id, word: firstWord(plan.input.name), type: plan.input.type, hasAccount: false });
          actions.investments.setSchedule(row.id, plan.schedule);
          result.create += 1;
        }
      }
      const words = new Set(imported.map((b) => `${b.type}:${b.word}`));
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
