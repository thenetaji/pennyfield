import { useLocalSearchParams } from "expo-router";

import { useAccounts, useSetting } from "@/data/hooks";
import { TransactionForm, type FormParams } from "@/features/transaction-form/form";
import { bankSmsPrefill } from "@/lib/sms/prefill";

type NewParams = FormParams & { sms?: string | string[] };

export default function NewTransaction() {
  const { sms, ...rest } = useLocalSearchParams<NewParams>();
  const accounts = useAccounts();
  const [defaultAccountId] = useSetting("default_account_id");
  const [aliases] = useSetting("title_aliases");
  const message = Array.isArray(sms) ? sms[0] : sms;
  const params = message ? { ...rest, ...bankSmsPrefill(message, accounts, defaultAccountId, aliases) } : rest;
  // Expo Router can reuse this screen when another Shortcut opens the same URL.
  // Remount its one-time draft initializer for each incoming message.
  return <TransactionForm key={message ?? "new"} mode="new" params={params} />;
}
