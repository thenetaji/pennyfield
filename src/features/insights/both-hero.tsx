import * as React from "react";
import { View } from "react-native";

import { AnimatedNumber, Text } from "@pennyfield/ui";
import { formatMoney, formatMoneyForSpeech } from "@pennyfield/money";

type BothHeroProps = {
  spent: number;
  earned: number;
  currency: string;
  locale?: string;
  decimals?: number;
};

/** Spent as the one big number; earned and the net on a quiet line under it. */
const BothHero = React.memo(function BothHero({
  spent,
  earned,
  currency,
  locale,
  decimals,
}: BothHeroProps) {
  const net = earned - spent;
  const money = (value: number, sign: "none" | "auto" = "none") =>
    formatMoney(value, currency, { locale, decimals, sign });
  const speech = (value: number) =>
    formatMoneyForSpeech(value, currency, { sign: "none", locale });
  return (
    <View className="pt-1">
      <View accessible accessibilityLabel={`Spent, ${speech(spent)}`}>
        <Text variant="subhead" tone="secondary">
          Spent
        </Text>
        <AnimatedNumber value={money(spent)} variant="hero" fit align="left" intro />
      </View>
      <View
        className="mt-1.5 flex-row items-baseline gap-4"
        accessible
        accessibilityLabel={`Earned, ${speech(earned)}. Net, ${net < 0 ? "minus " : ""}${speech(Math.abs(net))}`}
      >
        <Text variant="subhead" tone="secondary" numeric>
          {"Earned "}
          <Text variant="subhead" tone="income" numeric className="font-semibold">
            {money(earned)}
          </Text>
        </Text>
        <Text variant="subhead" tone="secondary" numeric>
          {"Net "}
          <Text
            variant="subhead"
            tone={net < 0 ? "expense" : "default"}
            numeric
            className="font-semibold"
          >
            {money(net, "auto")}
          </Text>
        </Text>
      </View>
    </View>
  );
});

export { BothHero };
