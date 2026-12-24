import { useRouter } from "expo-router";
import * as React from "react";
import { Platform, ScrollView, Share, View } from "react-native";

import { Button, Card, Input, Text } from "@pennyfield/ui";
import { useAccounts } from "@/data/hooks";

const LINK = "cadence://sms/";
const STEPS = [
  "In Shortcuts, create a Message automation for your bank’s sender.",
  "Set Message Contains to a word your bank uses, such as “Sent Rs” or “debited”, and choose Run Immediately.",
  "Use URL Encode on the message once in Shortcuts. Append that result to the link below, then use Open URLs.",
  "Create another automation for money received, such as “Received Rs” or “credited”.",
];

export default function SmsSettings() {
  const router = useRouter();
  const accounts = useAccounts();
  const [sms, setSms] = React.useState("");
  const hasInr = accounts.some((account) => account.currency === "INR");
  return (
    <ScrollView className="flex-1 bg-bg" contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-4 py-4 pb-12">
      <Text variant="subhead" tone="secondary">Supports Indian bank alerts in INR. Review the amount and account before saving.</Text>
      <Card className="gap-3">
        <Input value={sms} onChangeText={setSms} multiline placeholder="Paste a bank message" accessibilityLabel="Bank message" className="min-h-28" />
        <Button disabled={!sms.trim() || !hasInr} onPress={() => router.push({ pathname: "/transaction/new", params: { sms: sms.trim() } })}>Review transaction</Button>
        {!hasInr ? (
          <View className="gap-2">
            <Text variant="footnote" tone="secondary">Add an INR account to record these messages.</Text>
            <Button variant="secondary" onPress={() => router.push("/accounts/new")}>Add account</Button>
          </View>
        ) : null}
      </Card>
      {Platform.OS === "ios" ? (
        <View className="gap-4">
          <Text variant="headline">Use with Shortcuts</Text>
          {STEPS.map((step, index) => (
            <View key={step} className="flex-row gap-3">
              <Text variant="body" tone="secondary" numeric>{index + 1}.</Text>
              <Text variant="body" className="flex-1">{step}</Text>
            </View>
          ))}
          <Card className="gap-3">
            <Text variant="subhead" selectable>{LINK}</Text>
            <Button variant="secondary" size="sm" onPress={() => void Share.share({ message: LINK })}>Share link</Button>
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}
