import * as React from "react";
import { View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { HeroWash } from "@/components/app/surface";
import { formatMoney } from "@pennyfield/money";
import { useTokens } from "@pennyfield/theme";
import { Amount, Pressable, Text } from "@pennyfield/ui";
import type { DateKey } from "@pennyfield/dates";

export type YearRow = {
  key: string;
  from: DateKey;
  label: string;
  income: number;
  spent: number;
};

type Fmt = { currency: string; locale?: string; decimals?: number };

const leftLabel = (left: number) => (left >= 0 ? "Left" : "Overspent");

/** What is left of everything earned, then the same three figures for each year. Tap a year to open it. */
export function AllTimeSummary({
  income,
  spent,
  years,
  currency,
  locale,
  decimals,
  onOpenYear,
}: Fmt & {
  income: number;
  spent: number;
  years: readonly YearRow[];
  onOpenYear: (year: YearRow) => void;
}) {
  const money = (v: number) => formatMoney(v, currency, { locale, decimals });
  const short = (v: number) => formatMoney(v, currency, { locale, compact: true });
  const left = income - spent;
  return (
    <View>
      <HeroWash>
        <View className="px-5 pb-5 pt-4">
          <Text variant="footnote" tone="secondary" className="font-semibold">
            {leftLabel(left)}
          </Text>
          <Amount value={money(Math.abs(left))} variant="hero" tone={left >= 0 ? "default" : "expense"} />
          <SpentBar income={income} spent={spent} />
          <View className="mt-4 flex-row">
            <Side label="Earned" value={money(income)} />
            <Side label="Spent" value={money(spent)} end />
          </View>
        </View>
      </HeroWash>

      {years.length > 1 ? (
        <HeroWash className="mt-3">
          {[...years].reverse().map((y, i) => (
            <YearLine key={y.key} year={y} index={i} money={money} short={short} onPress={() => onOpenYear(y)} />
          ))}
        </HeroWash>
      ) : null}
    </View>
  );
}

/** The whole bar is what was earned; the filled part is what was spent. */
function SpentBar({ income, spent }: { income: number; spent: number }) {
  const { colors } = useTokens();
  const share = income > 0 ? Math.max(0, Math.min(1, spent / income)) : spent > 0 ? 1 : 0;
  return (
    <View className="mt-4 h-2 overflow-hidden rounded-full" style={{ backgroundColor: colors.fill }}>
      <View style={{ width: `${share * 100}%`, height: "100%", backgroundColor: colors.text, opacity: 0.85 }} />
    </View>
  );
}

function Side({ label, value, end }: { label: string; value: string; end?: boolean }) {
  return (
    <View className={`flex-1 ${end ? "items-end" : ""}`}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text variant="headline" numeric numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function YearLine({
  year,
  index,
  money,
  short,
  onPress,
}: {
  year: YearRow;
  index: number;
  money: (v: number) => string;
  short: (v: number) => string;
  onPress: () => void;
}) {
  const left = year.income - year.spent;
  return (
    <Animated.View
      entering={FadeInDown.delay(index * 50).duration(260)}
      className={index > 0 ? "border-t border-separator" : ""}
    >
      <Pressable
        role="button"
        scale={1}
        haptic="light"
        accessibilityLabel={`${year.label}, earned ${money(year.income)}, spent ${money(year.spent)}, ${leftLabel(left)} ${money(Math.abs(left))}`}
        accessibilityHint="Opens this year"
        onPress={onPress}
        className="flex-row items-center justify-between px-5 py-3.5 active:bg-fill"
      >
        <View className="min-w-0 flex-1 pr-3">
          <Text variant="headline">{year.label}</Text>
          <Text variant="footnote" tone="secondary" numeric numberOfLines={1} className="mt-0.5">
            {`Earned ${short(year.income)}, spent ${short(year.spent)}`}
          </Text>
        </View>
        <View className="items-end">
          <Text variant="headline" numeric tone={left >= 0 ? "default" : "expense"}>
            {money(Math.abs(left))}
          </Text>
          <Text variant="footnote" tone={left >= 0 ? "secondary" : "expense"} className="mt-0.5">
            {leftLabel(left)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}
