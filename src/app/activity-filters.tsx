import { Stack, useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, TextInput, View } from "react-native";

import {
  Chip,
  ListGroup,
  ListRow,
  barLeft,
  barRight,
  Button,
  Text,
} from "@pennyfield/ui";
import { AppIcon } from "@pennyfield/icons";
import {
  useAccounts,
  useCategories,
  usePeriodTransactions,
} from "@/data/hooks";
import {
  activeFilterCount,
  parseWhole,
  passesExtras,
  useActivityFilters,
} from "@/features/activity/filter-store";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { currencySymbol } from "@pennyfield/money";
import { haptic, useTokens } from "@pennyfield/theme";
import type { CategoryColorKey } from "@pennyfield/theme";

const KINDS = [
  { kind: "expense", label: "Expense" },
  { kind: "income", label: "Income" },
  { kind: "transfer", label: "Transfer" },
] as const;

const LENDING_KINDS = [
  { kind: "lent", label: "Lent" },
  { kind: "borrowed", label: "Borrowed" },
  { kind: "repaid_to_me", label: "Repaid to me" },
  { kind: "repaid_by_me", label: "Repaid by me" },
] as const;

/** A whole-number amount box; empty means no limit. */
function AmountBox({
  label,
  value,
  symbol,
  onChange,
}: {
  label: string;
  value: number | null;
  symbol: string;
  onChange: (value: number | null) => void;
}) {
  const { colors } = useTokens();
  const [text, setText] = React.useState(value === null ? "" : String(value));
  return (
    <View className="flex-1 gap-1">
      <Text variant="caption" tone="secondary" className="px-1">
        {label}
      </Text>
      <View className="h-11 flex-row items-center gap-1.5 rounded-[12px] bg-fill px-3">
        <Text variant="body" tone="tertiary">
          {symbol}
        </Text>
        <TextInput
          value={text}
          onChangeText={(next) => {
            setText(next);
            onChange(parseWhole(next));
          }}
          placeholder="Any"
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          keyboardType="decimal-pad"
          maxFontSizeMultiplier={2}
          accessibilityLabel={`${label} amount`}
          className="h-11 flex-1 text-[17px] text-foreground"
        />
      </View>
    </View>
  );
}

function Check() {
  const { colors } = useTokens();
  return <AppIcon name="checkmark" size={16} color={colors.accent} />;
}

export default function ActivityFilters() {
  const router = useRouter();
  const kinds = useActivityFilters((s) => s.kinds);
  const categoryId = useActivityFilters((s) => s.categoryId);
  const accountId = useActivityFilters((s) => s.accountId);
  const period = useActivityFilters((s) => s.period);
  const toggleKind = useActivityFilters((s) => s.toggleKind);
  const setCategory = useActivityFilters((s) => s.setCategory);
  const setAccount = useActivityFilters((s) => s.setAccount);
  const memoOnly = useActivityFilters((s) => s.memoOnly);
  const minAmount = useActivityFilters((s) => s.minAmount);
  const maxAmount = useActivityFilters((s) => s.maxAmount);
  const showRoundTrips = useActivityFilters((s) => s.showRoundTrips);
  const toggleMemo = useActivityFilters((s) => s.toggleMemo);
  const setMinAmount = useActivityFilters((s) => s.setMinAmount);
  const setMaxAmount = useActivityFilters((s) => s.setMaxAmount);
  const toggleRoundTrips = useActivityFilters((s) => s.toggleRoundTrips);
  const clearAll = useActivityFilters((s) => s.clear);
  const categories = useCategories();
  const accounts = useAccounts();
  const money = useMoneyContext();
  // Bumped on Reset so the amount boxes start empty again.
  const [resets, setResets] = React.useState(0);
  const clear = React.useCallback(() => {
    clearAll();
    setResets((n) => n + 1);
  }, [clearAll]);
  const active =
    activeFilterCount({ kinds, categoryId, accountId, memoOnly, minAmount, maxAmount }) > 0;

  const rows = usePeriodTransactions({
    ...period,
    kinds: kinds.length > 0 ? kinds : undefined,
    categoryId: categoryId ?? undefined,
    accountId: accountId ?? undefined,
  });
  const matches = React.useMemo(
    () => rows.filter((item) => passesExtras(item, { memoOnly, minAmount, maxAmount }, money)).length,
    [rows, memoOnly, minAmount, maxAmount, money],
  );
  const rangeWrong = minAmount !== null && maxAmount !== null && minAmount > maxAmount;

  const headerOptions = React.useMemo(
    () => ({
      ...barLeft({ label: "Reset", disabled: !active, onPress: clear }),
      ...barRight({ label: "Done", primary: true, onPress: () => router.back() }),
    }),
    [active, clear, router],
  );

  return (
    // The scroll view is the sheet's only root (see SheetScroll): no sibling footer, so the sheet can resize freely.
    <ScrollView
      className="flex-1 bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 pb-10 pt-2"
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={headerOptions} />
      <View className="px-4">
        <Text
          variant="footnote"
          tone="secondary"
          className="px-4 pb-2"
          accessibilityRole="header"
        >
          Type
        </Text>
        <View className="flex-row gap-2 px-4">
          {KINDS.map(({ kind, label }) => (
            <Chip
              key={kind}
              label={label}
              selected={kinds.includes(kind)}
              onPress={() => {
                haptic("selection");
                toggleKind(kind);
              }}
            />
          ))}
        </View>
        <View className="mt-2 flex-row flex-wrap gap-2 px-4">
          {LENDING_KINDS.map(({ kind, label }) => (
            <Chip
              key={kind}
              label={label}
              selected={kinds.includes(kind)}
              onPress={() => {
                haptic("selection");
                toggleKind(kind);
              }}
            />
          ))}
        </View>
      </View>
      <View className="px-4">
        <Text
          variant="footnote"
          tone="secondary"
          className="px-4 pb-2"
          accessibilityRole="header"
        >
          Amount
        </Text>
        <View key={resets} className="flex-row gap-3 px-4">
          <AmountBox
            label="From"
            value={minAmount}
            symbol={currencySymbol(money.displayCurrency)}
            onChange={setMinAmount}
          />
          <AmountBox
            label="Up to"
            value={maxAmount}
            symbol={currencySymbol(money.displayCurrency)}
            onChange={setMaxAmount}
          />
        </View>
        {rangeWrong ? (
          <Text variant="footnote" tone="warning" className="px-5 pt-2">
            From is above Up to
          </Text>
        ) : null}
      </View>
      <ListGroup header="Show">
        <ListRow
          label="Only with a memo"
          switchValue={memoOnly}
          onSwitchChange={toggleMemo}
        />
        <ListRow
          label="Round trips as two entries"
          switchValue={showRoundTrips}
          onSwitchChange={toggleRoundTrips}
        />
      </ListGroup>
      <ListGroup header="Category">
        {categories.map((category) => (
          <ListRow
            key={category.id}
            label={category.name}
            icon={{
              name: category.icon,
              color: category.color as CategoryColorKey,
            }}
            trailing={categoryId === category.id ? <Check /> : undefined}
            onPress={() => {
              haptic("selection");
              setCategory(categoryId === category.id ? null : category.id);
            }}
          />
        ))}
      </ListGroup>
      <ListGroup header="Account">
        {accounts.map((account) => (
          <ListRow
            key={account.id}
            label={account.name}
            icon={{
              name: account.icon,
              color: account.color as CategoryColorKey,
            }}
            trailing={accountId === account.id ? <Check /> : undefined}
            onPress={() => {
              haptic("selection");
              setAccount(accountId === account.id ? null : account.id);
            }}
          />
        ))}
      </ListGroup>
      <View className="px-4">
        <Button
          size="lg"
          onPress={() => router.back()}
          accessibilityLabel={`Show ${matches} transactions`}
        >
          {`Show ${matches} ${matches === 1 ? "transaction" : "transactions"}`}
        </Button>
      </View>
    </ScrollView>
  );
}
