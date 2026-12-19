import { useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, View } from "react-native";

import { formatMoney } from "@pennyfield/money";
import { Card, ListGroup, ListRow, OptionPicker, SectionHeader, Text } from "@pennyfield/ui";
import { useTokens } from "@pennyfield/theme";

import {
  useInvestmentInsights,
  useInvestments,
  useSetting,
  useTaxContext,
  useTaxYears,
  useTodayKey,
} from "@/data/hooks";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { taxYearOf } from "@/lib/investments/tax";
import { investmentTips, type Tip } from "@/lib/investments/tips";
import type { InvestmentType } from "@/db/schema";

import { dateLabel } from "./format";
import { InfoTip } from "./info-tip";
import { TdsCard } from "./insight-cards";
import { TipRow, TypeTile } from "./investments-screen";
import { useBondImport } from "./use-bond-import";

const SLAB_OPTIONS = [0, 5, 10, 15, 20, 25, 30].map((value) => ({
  value: value as number | null,
  label: `${value}%`,
}));

const TYPE_PLURAL: Record<InvestmentType, string> = {
  fd: "Fixed deposits",
  bond: "Bonds",
  gsec: "Government securities",
  tbill: "Treasury bills",
  other: "Other",
};

/** Everything behind the Investments page: tips, split, interest by year, tax, closed and import. */
export function InvestmentDetailsScreen() {
  const router = useRouter();
  const money = useMoneyContext();
  const today = useTodayKey();
  const list = useInvestments();
  const insights = useInvestmentInsights();
  const years = useTaxYears();
  const tax = useTaxContext();
  const { colors } = useTokens();
  const [slab, setSlab] = useSetting("tax_slab_percent");
  const [slabOpen, setSlabOpen] = React.useState(false);
  const currency = list[0]?.investment.currency ?? "INR";
  const runImport = useBondImport(currency);
  const decimals = money.showDecimals ? undefined : 0;
  const fmt = (minor: number) =>
    formatMoney(minor, currency, { locale: money.locale, sign: "none", decimals });

  const open = list.filter((s) => s.status !== "closed");
  const closed = list.filter((s) => s.status === "closed");
  const openInvestment = (id: string) =>
    router.push({ pathname: "/investments/[id]", params: { id } });
  const tips = investmentTips({
    investments: open.map((s) => s.investment),
    today,
    taxRate: insights.taxRate,
    fmt,
    dateLabel,
  });
  const openTip = (tip: Tip) => {
    if (tip.action === "slab") setSlabOpen(true);
    else if (tip.investmentId) openInvestment(tip.investmentId);
  };
  const thisYear = taxYearOf(today, tax.startMonth);
  const yearInterest = years.find((y) => y.startYear === thisYear)?.interest ?? 0;
  const maxYear = Math.max(1, ...insights.interestByYear.map((y) => y.amount));

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-24"
    >
      {tips.length > 0 ? (
        <>
          <SectionHeader title="For you" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {tips.map((tip, i) => (
              <TipRow
                key={tip.id}
                tip={tip}
                first={i === 0}
                onPress={tip.action !== undefined || tip.investmentId !== undefined ? () => openTip(tip) : undefined}
              />
            ))}
          </Card>
        </>
      ) : null}

      {insights.byType.length > 1 ? (
        <>
          <SectionHeader title="Split" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            <View className="flex-row gap-1 px-4 pt-4">
              {insights.byType.map((t, i) => (
                <View
                  key={t.type}
                  className="h-2 rounded-full"
                  style={{ flex: t.invested, backgroundColor: colors.text, opacity: 1 - i * 0.3 }}
                />
              ))}
            </View>
            {insights.byType.map((t) => (
              <View key={t.type} className="min-h-[58px] flex-row items-center gap-3 px-4 py-3">
                <TypeTile type={t.type} />
                <View className="min-w-0 flex-1">
                  <Text variant="callout" className="font-medium tracking-[-0.2px]">
                    {TYPE_PLURAL[t.type]}
                  </Text>
                  <Text variant="footnote" tone="secondary" className="mt-[3px]">
                    {[`${t.count} held`, t.rate !== null ? `${Number(t.rate.toFixed(2))}% average` : undefined]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <View className="items-end">
                  <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
                    {fmt(t.invested)}
                  </Text>
                  <Text variant="caption" tone="tertiary" numeric className="mt-[3px]">
                    {`${Math.round((t.invested / Math.max(1, insights.invested)) * 100)}%`}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {insights.interestByYear.length > 0 ? (
        <>
          <SectionHeader title="Interest by year" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {insights.interestByYear.map((y) => (
              <View key={y.year} className="px-4 py-3">
                <View className="flex-row items-center justify-between">
                  <Text variant="callout" className="font-medium">
                    {String(y.year)}
                  </Text>
                  <Text variant="callout" numeric className="font-semibold">
                    {`+${fmt(y.amount)}`}
                  </Text>
                </View>
                <View className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: colors.fill }}>
                  <View
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(3, (y.amount / maxYear) * 100)}%`, backgroundColor: colors.text }}
                  />
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <View className="mt-8">
        <TdsCard insights={insights} fmt={fmt} />
      </View>

      <SectionHeader title="Tax" />
      <ListGroup>
        <ListRow
          label="Tax by year"
          value={yearInterest > 0 ? `${fmt(yearInterest)} this year` : undefined}
          chevron
          onPress={() => router.push("/investments/tax")}
        />
        <ListRow
          label="Your tax slab"
          labelInfo={<InfoTip term="taxSlab" />}
          value={slab === null ? "Not set" : `${slab}%`}
          chevron
          onPress={() => setSlabOpen(true)}
        />
      </ListGroup>

      {closed.length > 0 ? (
        <>
          <SectionHeader title="Closed" />
          <ListGroup>
            {closed.map((s) => (
              <ListRow
                key={s.investment.id}
                label={s.investment.name}
                value={fmt(s.investment.amount)}
                subtitle={s.investment.closedOn ? `Closed ${dateLabel(s.investment.closedOn)}` : undefined}
                chevron
                onPress={() => openInvestment(s.investment.id)}
              />
            ))}
          </ListGroup>
        </>
      ) : null}

      <View className="mt-8">
        <ListGroup>
          <ListRow label="Import bond reports" chevron onPress={() => void runImport()} />
        </ListGroup>
      </View>

      <OptionPicker
        visible={slabOpen}
        title="Your income tax slab"
        options={[...SLAB_OPTIONS, { value: null, label: "Not set" }]}
        selected={slab}
        onSelect={setSlab}
        onClose={() => setSlabOpen(false)}
      />
    </ScrollView>
  );
}
