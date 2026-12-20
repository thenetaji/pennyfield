import { dayLabel } from "@pennyfield/dates";
import { AppIcon } from "@pennyfield/icons";
import { formatMoney, minorDigits } from "@pennyfield/money";
import { useTokens } from "@pennyfield/theme";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ListGroup,
  ListRow,
  OptionPicker,
  Pressable,
  Text,
  type Option,
} from "@pennyfield/ui";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as React from "react";
import { Platform, ScrollView, TextInput, View } from "react-native";
import {
  useAccounts,
  useCategories,
  useSearchTransactions,
  useSetting,
  useTodayKey,
} from "@/data/hooks";
import type { TransactionKind } from "@/db/schema";
import { passesExtras } from "@/features/activity/filter-store";
import { merchantTotals } from "@/features/activity/merchants";
import { pushRecentSearch } from "@/features/search/recent-searches";
import {
  AMOUNT_RANGES,
  DATE_RANGE_LABELS,
  dateRange,
  NO_FILTERS,
  SEARCH_KIND_LABELS,
  searchFilterCount,
  type AmountRangeKey,
  type DateRangeKey,
  type SearchFilters,
} from "@/features/search/search-filters";
import { TransactionDayList } from "@/features/transactions/transaction-day-list";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { normaliseTitle } from "@/lib/insights";

const DEBOUNCE_MS = 150;
const LIMIT = 200;
const MAX_MERCHANTS = 3;

export default function Search() {
  const router = useRouter();
  const { colors } = useTokens();
  const params = useLocalSearchParams<{ q?: string }>();
  const money = useMoneyContext();
  const [recent, setRecent] = useSetting("recent_searches");
  const [query, setQuery] = React.useState(params.q ?? "");
  const [term, setTerm] = React.useState(params.q ?? "");

  React.useEffect(() => {
    const timer = setTimeout(() => setTerm(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const active = query.trim() === "" ? "" : term;
  const today = useTodayKey();
  const [filters, setFilters] = React.useState<SearchFilters>(NO_FILTERS);
  const filterCount = searchFilterCount(filters);
  const sqlFilter = React.useMemo(
    () => ({
      kinds: filters.kind ? [filters.kind] : undefined,
      categoryId: filters.categoryId ?? undefined,
      accountId: filters.accountId ?? undefined,
      ...(filters.dates ? dateRange(filters.dates, today) : {}),
    }),
    [filters.kind, filters.categoryId, filters.accountId, filters.dates, today],
  );
  const found = useSearchTransactions(active, sqlFilter);
  const results = React.useMemo(() => {
    if (!filters.amount) return found;
    const range = AMOUNT_RANGES[filters.amount];
    return found.filter((item) =>
      passesExtras(item, { memoOnly: false, minAmount: range.min, maxAmount: range.max }, money),
    );
  }, [found, filters.amount, money]);

  const latest = React.useRef({ term: "", found: false, recent });
  React.useEffect(() => {
    latest.current = { term: active, found: results.length > 0, recent };
  });
  const remember = React.useCallback(
    (text: string) => setRecent(pushRecentSearch(latest.current.recent, text)),
    [setRecent],
  );
  useFocusEffect(
    React.useCallback(
      () => () => {
        if (latest.current.found) remember(latest.current.term);
      },
      [remember],
    ),
  );

  const typing = query.trim() !== "" || filterCount > 0;
  const needle = normaliseTitle(active);
  const merchants = React.useMemo(
    () =>
      needle === ""
        ? []
        : merchantTotals(results, "expense", money)
            .filter((m) => m.key.includes(needle) || needle.includes(m.key))
            .slice(0, MAX_MERCHANTS),
    [results, money, needle],
  );
  const fmt = (minor: number) =>
    formatMoney(minor, money.displayCurrency, {
      locale: money.locale,
      sign: "none",
      decimals: money.showDecimals ? undefined : 0,
    });
  const oldest = results[results.length - 1]?.dateKey ?? today;
  const header =
    merchants.length > 0 ? (
      <View className="gap-2 pt-2">
        {merchants.map((m) => (
          <Pressable
            key={m.key}
            role="button"
            scale={0.99}
            accessibilityLabel={`${m.title}, ${fmt(m.amount)} over ${m.count} payments, average ${fmt(m.average)}`}
            accessibilityHint="Opens every payment to this merchant"
            onPress={() =>
              router.push({
                pathname: "/payee",
                params: {
                  from: oldest,
                  to: today,
                  type: "custom",
                  kind: "expense",
                  key: m.key,
                  title: m.title,
                },
              })
            }
            className="mx-4"
          >
            <Card className="flex-row items-center gap-3 rounded-[18px] px-4 py-3.5">
              <View className="min-w-0 flex-1">
                <Text variant="headline" numberOfLines={1}>
                  {m.title}
                </Text>
                <Text
                  variant="footnote"
                  tone="secondary"
                  numeric
                  numberOfLines={1}
                >
                  {`${m.count} ${m.count === 1 ? "payment" : "payments"} · avg ${fmt(m.average)} · ${dayLabel(m.lastDate, today)}`}
                </Text>
              </View>
              <Text variant="headline" numeric>
                {fmt(m.amount)}
              </Text>
              <AppIcon
                name="chevron.right"
                size={12}
                color={colors.textTertiary}
              />
            </Card>
          </Pressable>
        ))}
      </View>
    ) : null;
  const footer =
    results.length >= LIMIT ? (
      <Text variant="footnote" tone="secondary" className="py-4 text-center">
        Showing first {LIMIT}
      </Text>
    ) : null;

  return (
    <View className="flex-1 bg-bg">
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-6">
        <View className="h-10 flex-1 flex-row items-center gap-2 rounded-[12px] bg-fill px-3">
          <AppIcon
            name="magnifyingglass"
            size={16}
            color={colors.textTertiary}
          />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Title, note or amount"
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            maxFontSizeMultiplier={2}
            onSubmitEditing={() => remember(query)}
            accessibilityLabel="Search"
            style={
              Platform.OS === "web"
                ? ({ outlineStyle: "none" } as object)
                : undefined
            }
            className="h-10 flex-1 text-[17px] text-foreground"
          />
        </View>
        <Button variant="barSecondary" size="sm" onPress={() => router.back()}>
          Cancel
        </Button>
      </View>
      <SearchFilterChips filters={filters} onChange={setFilters} />
      {typing && results.length === 0 && term === query ? (
        <EmptyState
          message="No matches"
          actionLabel={filterCount > 0 ? "Clear filters" : undefined}
          onAction={filterCount > 0 ? () => setFilters(NO_FILTERS) : undefined}
        />
      ) : typing ? (
        <TransactionDayList
          items={results}
          context={money}
          header={header}
          footer={footer}
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ paddingBottom: 32 }}
        />
      ) : recent.length > 0 ? (
        <View className="pt-4">
          <ListGroup header="Recent searches">
            {recent.slice(0, 5).map((entry) => (
              <ListRow
                key={entry}
                label={entry}
                onPress={() => {
                  setQuery(entry);
                  setTerm(entry);
                }}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}
    </View>
  );
}

type Picking = "kind" | "dates" | "category" | "account" | "amount";

/** Type, dates, category, account and amount, each a chip that opens a list; Clear when any is set. */
function SearchFilterChips({
  filters,
  onChange,
}: {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
}) {
  const money = useMoneyContext();
  const categories = useCategories();
  const accounts = useAccounts({ includeArchived: true });
  const [picking, setPicking] = React.useState<Picking | null>(null);
  const whole = (units: number) =>
    formatMoney(units * 10 ** minorDigits(money.displayCurrency), money.displayCurrency, {
      locale: money.locale,
      sign: "none",
      decimals: 0,
    });
  const amountLabel = (key: AmountRangeKey) => {
    const { min, max } = AMOUNT_RANGES[key];
    if (min === null && max !== null) return `Under ${whole(max)}`;
    if (max === null && min !== null) return `Over ${whole(min)}`;
    return `${whole(min ?? 0)} – ${whole(max ?? 0)}`;
  };
  const category = categories.find((c) => c.id === filters.categoryId);
  const account = accounts.find((a) => a.id === filters.accountId);
  const chips: { key: Picking; label: string; selected: boolean; icon?: string }[] = [
    {
      key: "kind",
      label: filters.kind ? SEARCH_KIND_LABELS[filters.kind] : "Type",
      selected: filters.kind !== null,
    },
    {
      key: "dates",
      label: filters.dates ? DATE_RANGE_LABELS[filters.dates] : "Any time",
      selected: filters.dates !== null,
    },
    {
      key: "category",
      label: category?.name ?? "Category",
      selected: !!category,
      icon: category?.icon,
    },
    {
      key: "account",
      label: account?.name ?? "Account",
      selected: !!account,
      icon: account?.icon,
    },
    {
      key: "amount",
      label: filters.amount ? amountLabel(filters.amount) : "Amount",
      selected: filters.amount !== null,
    },
  ];

  const pickers: Record<
    Picking,
    { title: string; options: readonly Option<string | null>[]; selected: string | null; set: (v: string | null) => void }
  > = {
    kind: {
      title: "Type",
      options: [
        { value: null, label: "Any type" },
        ...(Object.keys(SEARCH_KIND_LABELS) as TransactionKind[]).map((k) => ({
          value: k,
          label: SEARCH_KIND_LABELS[k],
        })),
      ],
      selected: filters.kind,
      set: (v) => onChange({ ...filters, kind: v as TransactionKind | null }),
    },
    dates: {
      title: "Dates",
      options: [
        { value: null, label: "Any time" },
        ...(Object.keys(DATE_RANGE_LABELS) as DateRangeKey[]).map((k) => ({
          value: k,
          label: DATE_RANGE_LABELS[k],
        })),
      ],
      selected: filters.dates,
      set: (v) => onChange({ ...filters, dates: v as DateRangeKey | null }),
    },
    category: {
      title: "Category",
      options: [
        { value: null, label: "Any category" },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
      selected: filters.categoryId,
      set: (v) => onChange({ ...filters, categoryId: v }),
    },
    account: {
      title: "Account",
      options: [
        { value: null, label: "Any account" },
        ...accounts.map((a) => ({ value: a.id, label: a.name })),
      ],
      selected: filters.accountId,
      set: (v) => onChange({ ...filters, accountId: v }),
    },
    amount: {
      title: "Amount",
      options: [
        { value: null, label: "Any amount" },
        ...(Object.keys(AMOUNT_RANGES) as AmountRangeKey[]).map((k) => ({
          value: k,
          label: amountLabel(k),
        })),
      ],
      selected: filters.amount,
      set: (v) => onChange({ ...filters, amount: v as AmountRangeKey | null }),
    },
  };
  const open = picking ? pickers[picking] : null;

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="items-center gap-2 px-4 pb-2"
        className="grow-0"
      >
        {chips.map((chip) => (
          <Chip
            key={chip.key}
            label={chip.label}
            icon={chip.icon}
            selected={chip.selected}
            trailingIcon="chevron.down"
            onPress={() => setPicking(chip.key)}
          />
        ))}
        {searchFilterCount(filters) > 0 ? (
          <Pressable
            role="button"
            scale={1}
            dimTo={0.6}
            onPress={() => onChange(NO_FILTERS)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="h-8 justify-center px-2"
          >
            <Text variant="callout" tone="accent">
              Clear
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <OptionPicker
        visible={open !== null}
        title={open?.title ?? ""}
        options={open?.options ?? []}
        selected={open?.selected ?? null}
        onSelect={(value) => {
          open?.set(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </>
  );
}
