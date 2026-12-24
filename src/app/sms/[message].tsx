import { useLocalSearchParams } from "expo-router";

import { useAccounts, useSetting } from "@/data/hooks";
import { TransactionForm } from "@/features/transaction-form/form";
import { bankSmsPrefill } from "@/lib/sms/prefill";

/** A path segment keeps encoded SMS characters intact through Expo Router. */
export default function SmsTransaction() {
  const { message } = useLocalSearchParams<{ message: string | string[] }>();
  const accounts = useAccounts();
  const [defaultAccountId] = useSetting("default_account_id");
  const [aliases] = useSetting("title_aliases");
  const sms = Array.isArray(message) ? message[0] : message;
  return (
    <TransactionForm
      key={sms ?? "sms"}
      mode="new"
      params={sms ? bankSmsPrefill(sms, accounts, defaultAccountId, aliases) : {}}
    />
  );
}
