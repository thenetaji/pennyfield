import * as React from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  Button,
  CurrencyPicker,
  ListGroup,
  ListRow,
  Text,
} from "@pennyfield/ui";
import { getCurrency } from "@pennyfield/money";
import { haptic } from "@pennyfield/theme";

import { useActions } from "@/data/actions";
import { defaultCurrencyCode } from "@/lib/default-currency";

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const actions = useActions();
  const [currency, setCurrency] = React.useState(defaultCurrencyCode);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const starting = React.useRef(false);
  const currencyName = getCurrency(currency)?.name[0] ?? currency;
  const name = currencyName.charAt(0).toUpperCase() + currencyName.slice(1);

  const start = () => {
    if (starting.current) return;
    starting.current = true;
    const account = actions.accounts.create({
      name: "Cash",
      type: "cash",
      currency,
      openingBalance: 0,
      color: "blue",
      isDefault: true,
    });
    actions.settings.set("display_currency", currency);
    actions.settings.set("default_account_id", account.id);
    actions.settings.set("tax_rules", "general");
    actions.settings.set("onboarding_done", true);
    haptic("success");
  };

  return (
    <View
      className="flex-1 bg-bg"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow justify-center gap-8 py-8"
      >
        <View className="gap-3 px-6">
          <Text variant="largeTitle" accessibilityRole="header">
            Choose your currency
          </Text>
          <Text variant="body" tone="secondary">
            Choose the currency for your first account. You can add accounts in
            other currencies later.
          </Text>
        </View>
        <ListGroup>
          <ListRow
            label="Currency"
            subtitle={name}
            value={currency}
            chevron
            onPress={() => setPickerOpen(true)}
          />
        </ListGroup>
      </ScrollView>
      <View className="px-5">
        <Button size="lg" onPress={start}>
          Continue
        </Button>
      </View>
      <CurrencyPicker
        visible={pickerOpen}
        selected={currency}
        onSelect={setCurrency}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
