import * as React from "react";
import { View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { HeroWash } from "@/components/app/surface";
import { formatMoney } from "@pennyfield/money";
import { useTokens } from "@pennyfield/theme";
import { Amount, Text } from "@pennyfield/ui";

export type YearRow = {
  key: string;
  label: string;
  income: number;
  spent: number;
  /** Calendar months the year covers, clipped to the first entry and to today. */
  months: number;
  current: boolean;
  /** Categories whose monthly spend rose most since the previous year, in minor units. */
  movers?: { name: string; change: number }[];
  previousLabel?: string;
};

type Fmt = { currency: string; locale?: string; decimals?: number };

const rateOf = (income: number, spent: number) =>
  income > 0 ? Math.round(((income - spent) / income) * 100) : null;

/** Everything since the first entry, then one row per year. Years rarely cover 12 months, so each shows its monthly pace. */
export function AllTimeSummary({
  income,
  spent,
  months,
  years,
  yearTitle,
  currency,
  locale,
  decimals,
}: Fmt & { income: number; spent: number; months: number; years: readonly YearRow[]; yearTitle: string }) {
  const money = (v: number) => formatMoney(v, currency, { locale, decimals });
  const perMonth = (v: number) => formatMoney(Math.round(v / Math.max(1, months)), currency, { locale, decimals: 0 });
  const kept = income - spent;
  const rate = rateOf(income, spent);
  return (
    <View>
      <HeroWash>
        <View className="px-5 pb-5 pt-4">
          <Text variant="footnote" tone="secondary" className="font-semibold">
            {kept >= 0 ? "Saved" : "Overspent"}
          </Text>
          <Amount value={money(Math.abs(kept))} variant="hero" tone={kept >= 0 ? "default" : "expense"} />
          <Text variant="subhead" tone="secondary" numeric className="mt-0.5">
            {[rate !== null && kept >= 0 ? `${rate}% of income` : null, `${perMonth(Math.abs(kept))} a month`]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <KeptBar income={income} spent={spent} thick />
          <View className="mt-4 flex-row">
            <Side label="Came in" value={money(income)} sub={`${perMonth(income)} a month`} />
            <Side label="Went out" value={money(spent)} sub={`${perMonth(spent)} a month`} end />
          </View>
        </View>
      </HeroWash>

      {years.length > 0 ? (
        <>
          <Text
            variant="headline"
            accessibilityRole="header"
            className="px-5 pb-3 pt-8 text-[20px] font-bold leading-[25px] tracking-[-0.35px]"
          >
            {yearTitle}
          </Text>
          <HeroWash className="mt-0">
            {[...years].reverse().map((y, i) => (
              <YearLine key={y.key} year={y} index={i} money={money} fmt={{ currency, locale }} />
            ))}
          </HeroWash>
        </>
      ) : null}
    </View>
  );
}

/** One colour: the filled part is the share of income kept. */
function KeptBar({ income, spent, thick }: { income: number; spent: number; thick?: boolean }) {
  const { colors } = useTokens();
  const keptShare = income > 0 ? Math.max(0, Math.min(1, (income - spent) / income)) : 0;
  return (
    <View
      className={`${thick ? "mt-4 h-2" : "mt-2.5 h-1"} overflow-hidden rounded-full`}
      style={{ backgroundColor: colors.fill }}
    >
      <View style={{ width: `${keptShare * 100}%`, height: "100%", backgroundColor: colors.text, opacity: 0.85 }} />
    </View>
  );
}

function Side({ label, value, sub, end }: { label: string; value: string; sub: string; end?: boolean }) {
  return (
    <View className={`flex-1 ${end ? "items-end" : ""}`}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="headline" numeric numberOfLines={1}>
        {value}
      </Text>
      <Text variant="caption" tone="secondary" numeric numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
}

function spanLabel(year: YearRow) {
  const months = `${year.months} ${year.months === 1 ? "month" : "months"}`;
  if (year.current) return `${months} so far`;
  return year.months >= 12 ? "Full year" : months;
}

function YearLine({
  year,
  index,
  money,
  fmt,
}: {
  year: YearRow;
  index: number;
  money: (v: number) => string;
  fmt: { currency: string; locale?: string };
}) {
  const kept = year.income - year.spent;
  const rate = rateOf(year.income, year.spent);
  const perMonth = (v: number) =>
    formatMoney(Math.round(v / Math.max(1, year.months)), fmt.currency, { locale: fmt.locale, decimals: 0 });
  return (
    <Animated.View
      entering={FadeInDown.delay(index * 50).duration(260)}
      className={`px-5 py-4 ${index > 0 ? "border-t border-separator" : ""}`}
    >
      <View className="flex-row items-baseline justify-between">
        <Text variant="headline">{year.label}</Text>
        <Text variant="headline" numeric tone={kept >= 0 ? "default" : "expense"}>
          {`${kept >= 0 ? "" : "−"}${money(Math.abs(kept))}`}
        </Text>
      </View>
      <View className="mt-0.5 flex-row justify-between">
        <Text variant="caption" tone="secondary">
          {spanLabel(year)}
        </Text>
        <Text variant="caption" tone={kept >= 0 ? "secondary" : "expense"} numeric>
          {kept >= 0 ? (rate !== null ? `${rate}% saved` : "Saved") : "Overspent"}
        </Text>
      </View>
      <KeptBar income={year.income} spent={year.spent} />
      <Text variant="caption" tone="secondary" numeric className="mt-2">
        {`In ${perMonth(year.income)} · Out ${perMonth(year.spent)} a month`}
      </Text>
      {year.movers && year.movers.length > 0 ? (
        <View className="mt-3">
          <Text variant="caption" tone="secondary">
            {`Largest monthly increases since ${year.previousLabel}`}
          </Text>
          {year.movers.map((m) => (
            <View key={m.name} className="mt-1 flex-row justify-between">
              <Text variant="caption" tone="secondary" numberOfLines={1} className="flex-1 pr-3">
                {m.name}
              </Text>
              <Text variant="caption" tone="secondary" numeric>
                {`+${formatMoney(m.change, fmt.currency, { locale: fmt.locale, decimals: 0 })} a month`}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}
