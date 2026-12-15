import { parseAmountText } from "@pennyfield/money";
import { listAccountsWithBalances } from "@/db/repos/accounts";
import { listCategories } from "@/db/repos/categories";
import { setSetting } from "@/db/repos/settings";
import { createTransaction } from "@/db/repos/transactions";
import type { Db } from "@/db/types";
import { balanceCorrection, correctionCategory } from "./model";

/** Records every entered balance together, using current balances and each account's own currency. */
export function applyBalanceCheck(db: Db, values: Readonly<Record<string, string>>, now = Date.now()): number {
  return db.transaction((tx) => {
    const categories = listCategories(tx);
    let changed = 0;
    let entered = 0;
    for (const account of listAccountsWithBalances(tx)) {
      const text = values[account.id]?.trim();
      if (!text) continue;
      entered += 1;
      const counted = parseAmountText(text, account.currency);
      if (counted === null) throw new Error("Invalid balance");
      const fix = balanceCorrection(account.balance, counted);
      if (!fix) continue;
      createTransaction(tx, {
        kind: fix.kind,
        title: account.type === "cash"
          ? fix.kind === "expense" ? "Cash spent" : "Cash found"
          : "Balance correction",
        amount: fix.amount,
        accountId: account.id,
        categoryId: correctionCategory(categories, fix.kind),
        occurredAt: now,
        // A correction must not trigger a transfer from another account.
        noFunding: true,
      });
      changed += 1;
    }
    if (entered === 0) throw new Error("No balances entered");
    setSetting(tx, "balance_checked_at", now);
    return changed;
  });
}
