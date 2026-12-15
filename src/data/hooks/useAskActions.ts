import { eq } from "drizzle-orm";
import { useCallback } from "react";

import { keyToLocalMs, type DateKey } from "@pennyfield/dates";
import { minorDigits } from "@pennyfield/money";

import { useActions } from "@/data/actions";
import { useDb } from "@/db/context";
import { listAccountsWithBalances } from "@/db/repos/accounts";
import { listCategories } from "@/db/repos/categories";
import { listPeople } from "@/db/repos/people";
import { transactions } from "@/db/schema";
import type { Db } from "@/db/types";
import type { Proposal } from "@/lib/ask/actions";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Exact name first, then one that starts with or contains the asked name. */
function byName<T extends { name: string }>(list: readonly T[], name: string | undefined): T | undefined {
  if (!name) return undefined;
  const n = norm(name);
  if (!n) return undefined;
  return (
    list.find((x) => norm(x.name) === n) ??
    list.find((x) => norm(x.name).startsWith(n) || n.startsWith(norm(x.name))) ??
    list.find((x) => norm(x.name).includes(n))
  );
}

function pickAccount(db: Db, name: string | undefined) {
  const all = listAccountsWithBalances(db, { includeArchived: false });
  return byName(all, name) ?? all.find((a) => a.isDefault) ?? all[0];
}

const toMinor = (major: number, currency: string) => Math.round(major * 10 ** minorDigits(currency));

export type ApplyResult = { ok: true; id?: string; undo?: () => void } | { ok: false; error: string };

/** Saves one confirmed Ask card through the same actions the forms use. */
export function useApplyProposal(): (p: Proposal) => ApplyResult {
  const db = useDb();
  const actions = useActions();
  return useCallback(
    (p) => {
      try {
        if (p.type === "add") {
          const account = pickAccount(db, p.account);
          if (!account) return { ok: false, error: "Add an account first." };
          let personId: string | null = null;
          if (p.kind === "lent" || p.kind === "borrowed") {
            if (!p.person) return { ok: false, error: "Who was it? Tap Edit to pick the person." };
            personId = (byName(listPeople(db), p.person) ?? actions.people.create({ name: p.person })).id;
          }
          const category =
            p.kind === "expense" || p.kind === "income"
              ? byName(listCategories(db, p.kind), p.category)
              : undefined;
          const row = actions.transactions.create({
            kind: p.kind,
            title: p.title,
            memo: p.note ?? "",
            amount: toMinor(p.amount, account.currency),
            accountId: account.id,
            categoryId: category?.id ?? null,
            occurredAt: keyToLocalMs(p.date as DateKey, 12),
            personId,
          });
          return { ok: true, id: row.id, undo: () => actions.transactions.delete(row.id) };
        }
        if (p.type === "edit") {
          const row = db.select().from(transactions).where(eq(transactions.id, p.id)).get();
          if (!row) return { ok: false, error: "That entry is gone." };
          if (row.isSplit && (p.amount !== undefined || p.category))
            return { ok: false, error: "That entry is split; change it by hand." };
          const account = p.account ? pickAccount(db, p.account) : undefined;
          const category =
            p.category && (row.kind === "expense" || row.kind === "income")
              ? byName(listCategories(db, row.kind), p.category)
              : undefined;
          if (p.category && !category) return { ok: false, error: `No category called ${p.category}.` };
          const currency = account?.currency ?? row.currency;
          const before = { ...row };
          const input = {
            kind: row.kind,
            title: p.title ?? row.title,
            memo: p.note ?? row.memo,
            amount: p.amount !== undefined ? toMinor(p.amount, currency) : row.amount,
            accountId: account?.id ?? row.accountId,
            categoryId: category?.id ?? row.categoryId,
            transferAccountId: row.transferAccountId,
            transferAmount: row.transferAmount,
            occurredAt: p.date ? keyToLocalMs(p.date as DateKey, 12) : row.occurredAt,
            recurringRuleId: row.recurringRuleId,
            personId: row.personId,
          };
          actions.transactions.update(p.id, input);
          return {
            ok: true,
            id: p.id,
            undo: () =>
              actions.transactions.update(p.id, {
                ...input,
                title: before.title,
                memo: before.memo,
                amount: before.amount,
                accountId: before.accountId,
                categoryId: before.categoryId,
                occurredAt: before.occurredAt,
              }),
          };
        }
        if (p.type === "delete") {
          const snapshot = actions.transactions.delete(p.id);
          if (!snapshot) return { ok: false, error: "That entry is gone." };
          return { ok: true, undo: () => actions.transactions.restore(snapshot) };
        }
        const account = p.account ? pickAccount(db, p.account) : undefined;
        const currency = account?.currency ?? "INR";
        const row = actions.investments.create({
          name: p.name,
          type: p.investmentType,
          platform: p.platform ?? "",
          amount: toMinor(p.amount, currency),
          rate: p.rate ?? null,
          payout: p.payout,
          buyDate: p.buyDate as DateKey,
          maturityDate: (p.maturityDate as DateKey | undefined) ?? null,
          fromAccountId: account?.id ?? null,
        });
        return { ok: true, id: row.id, undo: () => actions.investments.delete(row.id) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Could not save." };
      }
    },
    [db, actions],
  );
}
