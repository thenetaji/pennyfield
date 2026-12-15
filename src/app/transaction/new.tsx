import { useLocalSearchParams } from "expo-router";

import { useAccounts, useSetting } from "@/data/hooks";
import { TransactionForm, type FormParams } from "@/features/transaction-form/form";
import { bankSmsPrefill } from "@/lib/sms/prefill";

type NewParams = FormParams & { sms?: string };

export default function NewTransaction() {
  const { sms, ...rest } = useLocalSearchParams<NewParams>();
  const accounts = useAccounts();
  const [defaultAccountId] = useSetting("default_account_id");
  const params = sms ? { ...rest, ...bankSmsPrefill(sms, accounts, defaultAccountId) } : rest;
  return <TransactionForm mode="new" params={params} />;
}
