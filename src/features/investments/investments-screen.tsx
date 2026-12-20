import { useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, View } from "react-native";

import { addMonths, makeKey, parseKey, type DateKey } from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { Amount, Button, Card, EmptyState, Pressable, SectionHeader, Text } from "@pennyfield/ui";
import { AppIcon } from "@pennyfield/icons";
import { useTokens } from "@pennyfield/theme";

import { useInvestmentInsights, useInvestments, useTodayKey } from "@/data/hooks";
import { StatStrip, type Stat } from "@/features/activity-chart/monthly-card";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import type { UpcomingPayout } from "@/lib/investments/returns";

import { dateLabel, rateLabel } from "./format";
import { nextPayments, weightedRate } from "./holdings";
import { useHoldingsView } from "./holdings-store";
import {
  AllocationCard,
  HoldingControls,
  HoldingsList,
  HoldingsSearchField,
  useShownHoldings,
} from "./holdings-view";
import { MonthBars } from "./insight-cards";
import { useBondImport } from "./use-bond-import";

import { PayoutList } from "./payout-list";

export { Hairline, TypeTile } from "./holdings-view";

/** The Investments page of the Activity tab: what is invested, what it pays and when. Breakdowns and tools live on Details. */
export function InvestmentsPage() {
  const router = useRouter();
  const money = useMoneyContext();
  const today = useTodayKey();
  const list = useInvestments();
  const insights = useInvestmentInsights();
  const { colors } = useTokens();
  const currency = insights.currency;
  const runImport = useBondImport(currency);
  const searching = useHoldingsView((s) => s.searching);
  const clearHoldings = useHoldingsView((s) => s.clear);
  const open = React.useMemo(() => list.filter((s) => s.status !== "closed"), [list]);
  const shown = useShownHoldings(open, today);
  const nextByInvestment = React.useMemo(
    () => nextPayments(insights.payments, today),
    [insights.payments, today],
  );

  if (list.length === 0) {
    return (
      <View className="items-center px-6 pt-24">
        <View
          className="mb-5 h-16 w-16 items-center justify-center rounded-[20px]"
          style={{ backgroundColor: colors.fill }}
        >
          <AppIcon name="chart.line.uptrend.xyaxis" size={30} color={colors.text} />
        </View>
        <Text variant="title2" className="text-center">
          No investments yet
        </Text>
        <View className="mt-8 gap-3 self-stretch">
          <Button size="lg" onPress={() => void runImport()}>
            Import bond reports
          </Button>
          <Button size="lg" variant="secondary" onPress={() => router.push("/investments/new")}>
            Add manually
          </Button>
        </View>
      </View>
    );
  }

  const decimals = money.showDecimals ? undefined : 0;
  const fmt = (minor: number) =>
    formatMoney(minor, currency, { locale: money.locale, sign: "none", decimals });
  const openInvestment = (id: string) =>
    router.push({ pathname: "/investments/[id]", params: { id } });

  const received = list.reduce((sum, s) => sum + s.totals.interest - s.totals.tds, 0);
  const next = insights.payments.find((p) => !p.payoutId && p.dateKey > today);
  const nextAmount = next ? insights.payments.reduce((sum, p) =>
    !p.payoutId && p.dateKey === next.dateKey ? sum + p.amount : sum, 0) : 0;
  const income = interestByMonth(insights.upcoming, today);
  const incomeTotal = income.reduce((sum, m) => sum + m.amount, 0);
  const rate = weightedRate(open);
  const stats: Stat[] = [
    { label: "Current value", value: fmt(insights.currentValue) },
    { label: "Interest to come", value: fmt(insights.interestToCome), tone: "income" },
    { label: "Received", value: fmt(received) },
  ];
  return (
    <ScrollView
      className="flex-1"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-24"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {searching ? <HoldingsSearchField /> : null}
      {searching ? null : (
        <>
          <View className="px-5 pt-4">
            <Text variant="subhead" tone="secondary">Invested</Text>
            <Amount value={fmt(insights.invested)} variant="hero" className="mt-1" />
            <Text variant="footnote" tone="secondary" numeric className="mt-1">
              {[
                `${open.length} ${open.length === 1 ? "holding" : "holdings"}`,
                rate === null ? undefined : `avg ${rateLabel(rate)}`,
                insights.xirr === null ? undefined : `${insights.xirr.toFixed(2)}% XIRR`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          <Card className="mx-4 mt-4 rounded-[20px] px-4 pb-3 pt-3.5">
            <StatStrip stats={stats} />
            <View className="flex-row items-center gap-3 pt-2">
              <View
                className="h-8 w-8 items-center justify-center rounded-[10px]"
                style={{ backgroundColor: colors.fill }}
              >
                <AppIcon name="calendar" size={16} color={colors.text} />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="footnote" tone="secondary">
                  {next ? "Next payment" : "No payments coming"}
                </Text>
                {next ? (
                  <Text variant="subhead" numberOfLines={1} className="font-medium">
                    {`${dateLabel(next.dateKey)} · ${next.name}`}
                  </Text>
                ) : null}
              </View>
              {next ? (
                <Text variant="headline" numeric>{fmt(nextAmount)}</Text>
              ) : null}
            </View>
          </Card>
          <View className="mt-4 flex-row flex-wrap gap-2 px-5">
            <Button size="sm" onPress={() => void runImport()}>Import reports</Button>
            <Button size="sm" variant="secondary" onPress={() => router.push("/investments/new")}>
              Add manually
            </Button>
          </View>
          {open.length > 0 ? (
            <>
              <SectionHeader title="Allocation" />
              <AllocationCard open={open} fmt={fmt} />
            </>
          ) : null}
          <PayoutList rows={insights.payments} fmt={fmt} />
        </>
      )}
      {open.length > 0 ? (
        <>
          {searching ? null : (
            <SectionHeader
              title="Holdings"
              actionLabel={shown.filtered ? `${shown.shown.length} of ${open.length}` : undefined}
            />
          )}
          <View className={searching ? "pt-2" : undefined}>
            <HoldingControls open={open} platformCount={shown.platformCount} />
          </View>
          {shown.shown.length === 0 ? (
            <EmptyState message="No matches" actionLabel="Clear filters" onAction={clearHoldings} />
          ) : (
            <HoldingsList
              sections={shown.sections}
              fmt={fmt}
              today={today}
              next={nextByInvestment}
              toCome={(id) => insights.returns[id]?.interestToCome ?? 0}
              onOpen={openInvestment}
            />
          )}
        </>
      ) : null}

      {incomeTotal > 0 && !searching ? (
        <>
          <SectionHeader title="Income" />
          <Card className="mx-4 rounded-[20px] px-4 pb-3 pt-3.5">
            <View className="flex-row items-baseline justify-between pb-2">
              <Text variant="footnote" tone="secondary">
                Estimated interest
              </Text>
              <Text variant="footnote" tone="secondary" numeric>
                {fmt(incomeTotal)}
              </Text>
            </View>
            <MonthBars
              data={income}
              currency={currency}
              locale={money.locale}
              fmt={fmt}
              label="Monthly interest, next 12 months"
            />
          </Card>
        </>
      ) : null}

      {searching ? null : (
        <Card className="mx-4 mt-8 overflow-hidden rounded-[20px] p-0">
          <Pressable
            role="button"
            scale={0.98}
            onPress={() => router.push("/investments/details")}
            className="min-h-[58px] flex-row items-center gap-3 px-4 py-3"
          >
            <View className="min-w-0 flex-1">
              <Text variant="callout" className="font-medium tracking-[-0.2px]">
                Portfolio details
              </Text>
              <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
                Tax and closed holdings
              </Text>
            </View>
            <AppIcon name="chevron.right" size={13} color={colors.textTertiary} />
          </Pressable>
        </Card>
      )}
    </ScrollView>
  );
}

/** Interest due in each of the next 12 calendar months, this month first. */
function interestByMonth(upcoming: readonly UpcomingPayout[], today: DateKey) {
  const { year, month } = parseKey(today);
  const first = makeKey(year, month, 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ key: addMonths(first, i), amount: 0 }));
  for (const p of upcoming) {
    if (p.kind !== "interest") continue;
    const slot = months.find((m) => m.key.slice(0, 7) === p.dateKey.slice(0, 7));
    if (slot) slot.amount += p.amount;
  }
  return months;
}
