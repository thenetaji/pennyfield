import type * as React from "react";
import { ScrollView } from "react-native";

import { Chip, Pressable, Text } from "@pennyfield/ui";
import { useAccounts, useCategories } from "@/data/hooks";
import type { TransactionKind } from "@/db/schema";

import { formatMoney, minorDigits } from "@pennyfield/money";
import { haptic } from "@pennyfield/theme";

import { nextAmountStep, useActivityFilters } from "./filter-store";

const KIND_LABEL: Record<TransactionKind, string> = {
  expense: "Expense",
  income: "Income",
  transfer: "Transfer",
  lent: "Lent",
  borrowed: "Borrowed",
  repaid_to_me: "Repaid to me",
  repaid_by_me: "Repaid by me",
};

const QUICK_KINDS = ["expense", "income"] as const;

/** Quick filters (type, memo, amount) plus any filter set in the sheet; Clear when something is on. */
function FilterChips({
  currency,
  locale,
  leading,
}: {
  currency: string;
  locale?: string;
  /** A view switch drawn before the filters, in the same row. */
  leading?: React.ReactNode;
}) {
  const kinds = useActivityFilters((s) => s.kinds);
  const categoryId = useActivityFilters((s) => s.categoryId);
  const accountId = useActivityFilters((s) => s.accountId);
  const memoOnly = useActivityFilters((s) => s.memoOnly);
  const minAmount = useActivityFilters((s) => s.minAmount);
  const maxAmount = useActivityFilters((s) => s.maxAmount);
  const setMaxAmount = useActivityFilters((s) => s.setMaxAmount);
  const toggleMemo = useActivityFilters((s) => s.toggleMemo);
  const showRoundTrips = useActivityFilters((s) => s.showRoundTrips);
  const toggleRoundTrips = useActivityFilters((s) => s.toggleRoundTrips);
  const setMinAmount = useActivityFilters((s) => s.setMinAmount);
  const toggleKind = useActivityFilters((s) => s.toggleKind);
  const setCategory = useActivityFilters((s) => s.setCategory);
  const setAccount = useActivityFilters((s) => s.setAccount);
  const clear = useActivityFilters((s) => s.clear);
  const categories = useCategories();
  const accounts = useAccounts({ includeArchived: true });

  const category = categoryId
    ? categories.find((c) => c.id === categoryId)
    : undefined;
  const account = accountId
    ? accounts.find((a) => a.id === accountId)
    : undefined;
  const any =
    kinds.length > 0 ||
    !!category ||
    !!account ||
    memoOnly ||
    minAmount !== null ||
    maxAmount !== null;
  const amountLabel = `Over ${formatMoney((minAmount ?? nextAmountStep(null) ?? 0) * 10 ** minorDigits(currency), currency, { locale, sign: "none", decimals: 0 })}`;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="items-center gap-2 px-4 py-1"
      keyboardShouldPersistTaps="handled"
    >
      {leading}
      {QUICK_KINDS.map((kind) => (
        <Chip
          key={kind}
          label={KIND_LABEL[kind]}
          selected={kinds.includes(kind)}
          onPress={() => {
            haptic("selection");
            toggleKind(kind);
          }}
        />
      ))}
      {kinds
        .filter((kind) => !(QUICK_KINDS as readonly string[]).includes(kind))
        .map((kind) => (
          <Chip
            key={kind}
            label={KIND_LABEL[kind]}
            selected
            onPress={() => toggleKind(kind)}
          />
        ))}
      <Chip
        label="With memo"
        selected={memoOnly}
        onPress={() => {
          haptic("selection");
          toggleMemo();
        }}
      />
      <Chip
        label={amountLabel}
        selected={minAmount !== null}
        onPress={() => {
          haptic("selection");
          setMinAmount(nextAmountStep(minAmount));
        }}
      />
      <Chip
        label="Round trips"
        selected={showRoundTrips}
        onPress={() => {
          haptic("selection");
          toggleRoundTrips();
        }}
      />
      {maxAmount !== null ? (
        <Chip
          label={`Under ${formatMoney(maxAmount * 10 ** minorDigits(currency), currency, { locale, sign: "none", decimals: 0 })}`}
          selected
          onPress={() => setMaxAmount(null)}
        />
      ) : null}
      {category ? (
        <Chip
          label={category.name}
          icon={category.icon}
          selected
          onPress={() => setCategory(null)}
        />
      ) : null}
      {account ? (
        <Chip
          label={account.name}
          icon={account.icon}
          selected
          onPress={() => setAccount(null)}
        />
      ) : null}
      {any ? (
      <Pressable
        role="button"
        scale={1}
        dimTo={0.6}
        onPress={clear}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        className="h-8 justify-center px-2"
      >
        <Text variant="callout" tone="accent">
          Clear
        </Text>
      </Pressable>
      ) : null}
    </ScrollView>
  );
}

export { FilterChips };
