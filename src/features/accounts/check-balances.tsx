import { useRouter } from "expo-router";
import * as React from "react";
import { Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Card, Input, showToast, Text } from "@pennyfield/ui";
import { formatMoney, parseAmountText } from "@pennyfield/money";
import { useAccounts } from "@/data/hooks";
import { notifyChange } from "@/data/changes";
import { useDb } from "@/db/context";
import { scheduleRemindersSoon } from "@/lib/reminders";
import { balanceCorrection } from "./model";
import { applyBalanceCheck } from "./check-balances-model";

export function CheckBalancesScreen() {
  const router = useRouter();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const accounts = useAccounts();
  const [values, setValues] = React.useState<Record<string, string>>({});
  const saved = React.useRef(false);
  const entered = accounts.filter((a) => values[a.id]?.trim());
  const invalid = entered.some((a) => parseAmountText(values[a.id]!, a.currency) === null);
  const changes = entered.filter((a) => {
    const counted = parseAmountText(values[a.id]!, a.currency);
    return counted !== null && counted !== a.balance;
  });

  const save = () => {
    if (saved.current || invalid || entered.length === 0) return;
    saved.current = true;
    try {
      const changed = applyBalanceCheck(db, values);
      notifyChange();
      scheduleRemindersSoon(db);
      showToast({ message: changed === 0 ? "Balances match" : `${changed} ${changed === 1 ? "balance updated" : "balances updated"}` });
      router.back();
    } catch {
      saved.current = false;
      showToast({ message: "Balances couldn’t be saved. Try again.", haptic: "warning" });
    }
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerClassName="gap-4 px-4 py-4 pb-8" automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}>
        <Text variant="subhead" tone="secondary">
          Enter the balances shown by your bank, or count your cash. Leave accounts blank to skip them.
        </Text>
        {accounts.map((account) => {
          const text = values[account.id] ?? "";
          const counted = text.trim() ? parseAmountText(text, account.currency) : null;
          const fix = counted === null ? null : balanceCorrection(account.balance, counted);
          return (
            <Card key={account.id} className="gap-2">
              <View className="flex-row items-baseline justify-between gap-3">
                <Text variant="headline" className="flex-1">{account.name}</Text>
                <Text variant="footnote" tone="secondary">{account.currency}</Text>
              </View>
              <Text variant="footnote" tone="secondary" numeric>
                Recorded: {formatMoney(account.balance, account.currency)}
              </Text>
              <Input value={text} onChangeText={(value) => setValues((current) => ({ ...current, [account.id]: value }))} placeholder="Current balance" accessibilityLabel={`Current balance for ${account.name}, ${account.currency}`} keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"} returnKeyType="done" />
              {text.trim() ? (
                <Text variant="footnote" tone={counted === null ? "warning" : "secondary"} numeric accessibilityLiveRegion="polite">
                  {counted === null ? "Enter a valid balance" : fix ? `${formatMoney(fix.amount, account.currency, { sign: "none" })} ${fix.kind === "expense" ? "to subtract" : "to add"}` : "Balance matches"}
                </Text>
              ) : null}
            </Card>
          );
        })}
        <Button size="lg" disabled={invalid || entered.length === 0} onPress={save}>
          {changes.length > 0 ? `Save ${changes.length === 1 ? "adjustment" : "adjustments"}` : "Confirm balances"}
        </Button>
        {changes.length > 0 ? <Text variant="footnote" tone="secondary">Each difference is recorded as one transaction.</Text> : null}
      </ScrollView>
    </View>
  );
}
