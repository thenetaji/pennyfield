import { FlashList } from "@shopify/flash-list";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as React from "react";
import { Alert, ScrollView, View, type LayoutChangeEvent } from "react-native";

import {
  barLeft,
  barRight,
  HeaderButton,
  EmptyState,
  Pressable,
  Chip,
  Text,
} from "@pennyfield/ui";
import { CalendarView } from "@/features/calendar/calendar-view";
import { monthOf, shiftMonth } from "@/features/calendar/grid";

import { InvestmentsPage } from "@/features/investments/investments-screen";
import { useHoldingsView } from "@/features/investments/holdings-store";
import { AddFab } from "@/components/app/add-fab";
import { foldRoundTrips } from "@/lib/ledger/round-trips";
import { TopWash } from "@/components/app/surface";
import { SelectionBar } from "@/features/transactions/selection-bar";
import { useSelection } from "@/features/transactions/selection-store";
import { OptionPicker, type Option } from "@pennyfield/ui";
import {
  useCategories,
  usePeriodTransactions,
  useSetting,
  useTodayKey,
} from "@/data/hooks";
import { merchantTotals } from "@/features/activity/merchants";
import { PayeeRow } from "@/features/insights/payee-row";
import type { Payee } from "@/features/insights/payees-model";
import { FilterChips } from "@/features/activity/filter-chips";
import {
  activeFilterCount,
  passesExtras,
  useActiveFilterCount,
  useActivityFilters,
} from "@/features/activity/filter-store";
import { DailyCard } from "@/features/activity-chart/daily-card";
import { MonthlyCard } from "@/features/activity-chart/monthly-card";
import { MonthPill } from "@/features/activity/month-pill";
import { sumItems } from "@/features/transactions/day-groups";
import { TransactionDayList } from "@/features/transactions/transaction-day-list";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import {
  monthName,
  monthShort,
  parseKey,
  periodLabel,
  recentMonthPeriods,
  type Period,
} from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { haptic } from "@pennyfield/theme";

const ALL = "all";
const ALL_TIME = { from: "0000-01-01", to: "9999-12-31" };
const MONTH_COUNT = 24;

function pillLabel(period: Period): string {
  const end = parseKey(period.to);
  return `${monthShort(end.month)} ${end.year}`;
}

function ActivityPage({ active }: { active: boolean }) {
  const selecting = useSelection((st) => st.ids.length > 0);
  const router = useRouter();
  const money = useMoneyContext();
  const today = useTodayKey();
  const [weekStart] = useSetting("week_start");
  const [monthStart] = useSetting("month_start");
  const months = React.useMemo(
    () => recentMonthPeriods(today, MONTH_COUNT, { weekStart, monthStart }),
    [today, weekStart, monthStart],
  );
  const [choice, setChoice] = React.useState<string | null>(null);
  const [picking, setPicking] = React.useState(false);

  const kinds = useActivityFilters((s) => s.kinds);
  const categoryId = useActivityFilters((s) => s.categoryId);
  const accountId = useActivityFilters((s) => s.accountId);
  const memoOnly = useActivityFilters((s) => s.memoOnly);
  const minAmount = useActivityFilters((s) => s.minAmount);
  const maxAmount = useActivityFilters((s) => s.maxAmount);
  const clear = useActivityFilters((s) => s.clear);
  const params = useLocalSearchParams<{
    filter?: string;
    view?: string;
    day?: string;
    now?: string;
  }>();
  const [focusDay, setFocusDay] = React.useState<string | null>(null);
  React.useEffect(() => {
    // Deep link / QA: `?filter=expense` opens with that type filter on.
    const kind = params.filter;
    if (kind === "expense" || kind === "income" || kind === "transfer") {
      useActivityFilters.getState().clear();
      useActivityFilters.getState().toggleKind(kind);
    }
  }, [params.filter]);
  const filtersActive =
    activeFilterCount({ kinds, categoryId, accountId, memoOnly, minAmount, maxAmount }) > 0;

  const allTime = choice === ALL;
  const month =
    (allTime ? undefined : months.find((m) => m.from === choice)) ?? months[0];
  const range =
    allTime || !month ? ALL_TIME : { from: month.from, to: month.to };
  const setPeriod = useActivityFilters((s) => s.setPeriod);
  React.useEffect(() => {
    setPeriod({ from: range.from, to: range.to });
  }, [range.from, range.to, setPeriod]);
  const queried = usePeriodTransactions({
    ...range,
    kinds: kinds.length > 0 ? kinds : undefined,
    categoryId: categoryId ?? undefined,
    accountId: accountId ?? undefined,
  });
  const showRoundTrips = useActivityFilters((s) => s.showRoundTrips);
  const items = React.useMemo(() => {
    const shown = showRoundTrips
      ? queried
      : foldRoundTrips(queried, (trip, out) => ({
          title: `${out.account.name} ⇄ ${out.transferAccount?.name ?? ""}`,
          memo: [
            trip.days === 0 ? "Round trip, back the same day" : `Round trip, back in ${trip.days} day${trip.days === 1 ? "" : "s"}`,
            trip.extra > 0
              ? `+${formatMoney(trip.extra, out.currency, { locale: money.locale, sign: "none" })} came back`
              : "",
            out.title,
          ]
            .filter(Boolean)
            .join(" · "),
        }));
    if (!memoOnly && minAmount === null && maxAmount === null) return shown;
    return shown.filter((item) =>
      passesExtras(item, { memoOnly, minAmount, maxAmount }, money),
    );
  }, [queried, showRoundTrips, memoOnly, minAmount, maxAmount, money]);

  const options = React.useMemo<readonly Option<string>[]>(
    () => [
      ...months.map((m) => ({ value: m.from, label: periodLabel(m) })),
      { value: ALL, label: "All time" },
    ],
    [months],
  );
  const selected = allTime ? ALL : (month?.from ?? ALL);
  const label = allTime || !month ? "All time" : pillLabel(month);

  const totals = React.useMemo(() => sumItems(items, money), [items, money]);
  const [byMerchant, setByMerchant] = React.useState(false);
  const merchantKind =
    kinds.length === 1 && kinds[0] === "income" ? "income" : "expense";
  const merchants = React.useMemo(
    () => (byMerchant ? merchantTotals(items, merchantKind, money) : []),
    [byMerchant, items, merchantKind, money],
  );
  const categoryRows = useCategories();
  const categoryById = React.useMemo(
    () => new Map(categoryRows.map((c) => [c.id, c])),
    [categoryRows],
  );
  const transferOnly = kinds.length === 1 && kinds[0] === "transfer";
  const decimals = money.showDecimals ? undefined : 0;
  const showSpent = kinds.length === 0 || kinds.includes("expense");
  const showEarned = kinds.length === 0 || kinds.includes("income");
  const summary = [
    ...(showSpent
      ? [
          {
            label: "Spent",
            value: formatMoney(totals.spent, money.displayCurrency, {
              locale: money.locale,
              sign: "none",
              decimals,
            }),
          },
        ]
      : []),
    ...(showEarned
      ? [
          {
            label: "Earned",
            value: formatMoney(totals.earned, money.displayCurrency, {
              locale: money.locale,
              sign: "none",
              decimals,
            }),
            tone: "income" as const,
          },
        ]
      : []),
    ...(showSpent && showEarned
      ? [
          {
            label: "Net",
            value: formatMoney(
              totals.earned - totals.spent,
              money.displayCurrency,
              {
                locale: money.locale,
                sign: "auto",
                decimals,
              },
            ),
            tone:
              totals.earned - totals.spent < 0
                ? ("expense" as const)
                : undefined,
          },
        ]
      : []),
  ];

  // Calendar mode: its own calendar-month state; the list keeps its period choice untouched.
  // `?view=calendar` opens in calendar mode (QA deep link).
  const [calendar, setCalendar] = React.useState(
    () => params.view === "calendar",
  );
  const [calMonth, setCalMonth] = React.useState<string | null>(null);
  React.useEffect(() => {
    const day = params.day;
    if (!day && !params.now) return;
    // A deep link (a day or "now") resets the view once, then the params are cleared.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalendar(false);
    const target = day ? months.find((m) => m.from <= day && day <= m.to) : undefined;
    setChoice(target && target.from !== months[0]?.from ? target.from : null);
    setFocusDay(day ?? null);
    router.setParams({ day: undefined, now: undefined });
  }, [params.day, params.now, months, router]);
  const [calDay, setCalDay] = React.useState<string | null>(null);
  const currentMonth = monthOf(today);
  const shownMonth = calMonth ?? currentMonth;
  const calLabel = React.useMemo(() => {
    const { year, month: m } = parseKey(`${shownMonth}-01`);
    return `${monthShort(m)} ${year}`;
  }, [shownMonth]);
  const calOptions = React.useMemo<readonly Option<string>[]>(
    () =>
      Array.from({ length: MONTH_COUNT }, (_, i) => {
        const value = shiftMonth(currentMonth, -i);
        const { year, month: m } = parseKey(`${value}-01`);
        return { value, label: `${monthName(m)} ${year}` };
      }),
    [currentMonth],
  );
  const stepMonth = React.useCallback(
    (delta: 1 | -1) => {
      const next = shiftMonth(shownMonth, delta);
      if (next > currentMonth) return;
      haptic("selection");
      setCalMonth(next === currentMonth ? null : next);
      setCalDay(null);
    },
    [shownMonth, currentMonth],
  );
  const calendarDay = calDay ?? (shownMonth === currentMonth ? today : null);
  const jumpToNow = React.useCallback(
    () => (calendar ? setCalMonth(null) : setChoice(null)),
    [calendar],
  );
  const filterCount = useActiveFilterCount();
  const headerOptions = React.useMemo(
    () => ({
      ...barLeft(
        <MonthPill
          label={calendar ? calLabel : label}
          onPress={() => setPicking(true)}
          onLongPress={jumpToNow}
        />,
      ),
      ...barRight(
        <View className="flex-row items-center">
          <HeaderButton
            symbol={calendar ? "activity" : "calendar"}
            label={calendar ? "List" : "Calendar"}
            onPress={() => setCalendar((v) => !v)}
          />
          {calendar ? null : (
            <HeaderButton
              symbol={
                filterCount > 0
                  ? "line.3.horizontal.decrease.circle.fill"
                  : "line.3.horizontal.decrease.circle"
              }
              label="Filters"
              onPress={() => router.push("/activity-filters")}
            />
          )}
          <HeaderButton
            symbol="magnifyingglass"
            label="Search"
            onPress={() => router.push("/search")}
          />
        </View>,
      ),
    }),
    [label, calLabel, calendar, jumpToNow, filterCount, router],
  );

  const header = (
    <View className="gap-3 pb-1 pt-2">
      {allTime || !month ? (
        <MonthlyCard
          months={months}
          viewedFrom={null}
          onPick={(picked) =>
            setChoice(picked.from === months[0]?.from ? null : picked.from)
          }
          locale={money.locale}
          stats={items.length > 0 && !transferOnly ? summary : []}
        />
      ) : (
        <DailyCard
          items={items}
          from={month.from}
          to={month.to}
          today={today}
          money={money}
          stats={items.length > 0 && !transferOnly ? summary : []}
          onPickDay={(day) => {
            setByMerchant(false);
            setFocusDay(day);
          }}
        />
      )}
      <FilterChips
        currency={money.displayCurrency}
        locale={money.locale}
        leading={
          items.length > 0 && !transferOnly ? (
            <Chip
              label="By merchant"
              selected={byMerchant}
              onPress={() => setByMerchant((v) => !v)}
            />
          ) : null
        }
      />
    </View>
  );

  const empty = filtersActive ? (
    <EmptyState
      message="No matches"
      actionLabel="Clear filters"
      onAction={clear}
    />
  ) : (
    <EmptyState
      message={
        allTime || !month
          ? "No transactions yet"
          : `Nothing in ${monthName(parseKey(month.to).month)}`
      }
      actionLabel="Add transaction"
      onAction={() => router.push("/transaction/new")}
    />
  );

  return (
    <View className="flex-1">
      {active ? <Stack.Screen options={headerOptions} /> : null}
      {calendar ? (
        <CalendarView
          month={shownMonth}
          selected={calendarDay}
          onSelect={setCalDay}
          onStep={stepMonth}
        />
      ) : items.length === 0 ? (
        <View className="flex-1">
          {header}
          {empty}
        </View>
      ) : byMerchant && !transferOnly ? (
        <FlashList
          data={merchants}
          keyExtractor={(m: Payee) => m.key}
          ListHeaderComponent={header}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingBottom: 96 }}
          ListEmptyComponent={<EmptyState message="No titled transactions" />}
          renderItem={({ item, index }: { item: Payee; index: number }) => (
            <View
              className={`mx-4 overflow-hidden ${index === 0 ? "mt-3" : ""}`}
              style={{
                borderTopLeftRadius: index === 0 ? 18 : 0,
                borderTopRightRadius: index === 0 ? 18 : 0,
                borderBottomLeftRadius: index === merchants.length - 1 ? 18 : 0,
                borderBottomRightRadius:
                  index === merchants.length - 1 ? 18 : 0,
              }}
            >
              <PayeeRow
                payee={item}
                category={
                  item.categoryId
                    ? (categoryById.get(item.categoryId) ?? null)
                    : null
                }
                currency={money.displayCurrency}
                locale={money.locale}
                showDecimals={money.showDecimals}
                max={merchants[0]?.amount ?? 0}
                separator={index < merchants.length - 1}
                onPress={() =>
                  router.push({
                    pathname: "/payee",
                    params: {
                      from: allTime
                        ? (items[items.length - 1]?.dateKey ?? today)
                        : range.from,
                      to: allTime ? today : range.to,
                      type: allTime ? "custom" : "month",
                      kind: merchantKind,
                      key: item.key,
                      title: item.title,
                    },
                  })
                }
              />
            </View>
          )}
        />
      ) : (
        <TransactionDayList
          items={items}
          context={money}
          header={header}
          focusDay={focusDay}
          contentContainerStyle={{ paddingBottom: 96 }}
        />
      )}
      {selecting || !active ? null : <AddFab />}
      <SelectionBar />
      <OptionPicker
        visible={picking && !calendar}
        title="Period"
        options={options}
        selected={selected}
        onSelect={(value) =>
          setChoice(value === months[0]?.from ? null : value)
        }
        onClose={() => setPicking(false)}
      />
      <OptionPicker
        visible={picking && calendar}
        title="Month"
        options={calOptions}
        selected={shownMonth}
        onSelect={(value) => {
          setCalMonth(value === currentMonth ? null : value);
          setCalDay(null);
        }}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

// Survives tab switches; a `page=investments` link overrides it.
let lastPage = 0;

export default function Activity() {
  const router = useRouter();
  const { page: pageParam } = useLocalSearchParams<{ page?: string }>();
  const [page, setPage] = React.useState(lastPage);
  const [width, setWidth] = React.useState(0);
  const scroller = React.useRef<ScrollView>(null);

  const go = React.useCallback((next: number, animated: boolean) => {
    lastPage = next;
    setPage(next);
    scroller.current?.scrollTo({ x: next * width, animated });
  }, [width]);

  React.useEffect(() => {
    if (pageParam !== "investments") return;
    // A deep link arrives after mount, so the page has to move here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    go(1, false);
    router.setParams({ page: undefined });
  }, [pageParam, go, router]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== width) setWidth(w);
  };
  React.useEffect(() => {
    if (width > 0) scroller.current?.scrollTo({ x: lastPage * width, animated: false });
  }, [width]);

  return (
    <View className="flex-1 bg-bg">
      <TopWash />
      {page === 1 ? (
        <Stack.Screen
          options={{
            headerLeft: () => null,
            unstable_headerLeftItems: () => [],
            ...barRight(
              <View className="flex-row items-center">
                <HeaderButton
                  symbol="magnifyingglass"
                  label="Search holdings"
                  onPress={() =>
                    useHoldingsView.getState().setSearching(!useHoldingsView.getState().searching)
                  }
                />
                <HeaderButton
                  symbol="plus"
                  label="Add investment"
                  onPress={() =>
                    Alert.alert("Add investment", undefined, [
                      { text: "From a screenshot (AI)", onPress: () => router.push({ pathname: "/explore/ask", params: { attach: "1" } }) },
                      { text: "Fill in by hand", onPress: () => router.push("/investments/new") },
                      { text: "Cancel", style: "cancel" },
                    ])
                  }
                />
              </View>,
            ),
          }}
        />
      ) : null}
      <View className="flex-row gap-5 px-5 pb-2 pt-1" accessibilityRole="tablist">
        {["Activity", "Investments"].map((title, i) => (
          <Pressable
            key={title}
            role="tab"
            accessibilityState={{ selected: page === i }}
            scale={0.97}
            onPress={() => {
              haptic("selection");
              go(i, true);
            }}
          >
            <Text
              variant="headline"
              tone={page === i ? "default" : "tertiary"}
              className="text-[20px] font-bold leading-[25px] tracking-[-0.35px]"
            >
              {title}
            </Text>
          </Pressable>
        ))}
      </View>
      <View className="flex-1" onLayout={onLayout}>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          contentOffset={{ x: lastPage * width, y: 0 }}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / (width || 1));
            if (next !== page && (next === 0 || next === 1)) {
              lastPage = next;
              setPage(next);
            }
          }}
        >
          <View style={{ width }}>
            <ActivityPage active={page === 0} />
          </View>
          <View style={{ width }}>
            <InvestmentsPage />
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
