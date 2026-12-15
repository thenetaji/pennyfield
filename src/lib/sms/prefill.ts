import { parseAmountText } from "@pennyfield/money";
import type { FormParams } from "@/features/transaction-form/form";
import { parseBankSms } from "./parse";

type SmsAccount = { id: string; name: string; currency: string };

/** Supported alerts are INR amounts; never reinterpret one in a foreign account. */
export function bankSmsPrefill(sms: string, accounts: readonly SmsAccount[], defaultAccountId?: string | null): FormParams {
  const parsed = parseBankSms(sms);
  if (!parsed) return { memo: sms };
  const ownCurrency = accounts.filter((account) => account.currency === "INR");
  const last4 = parsed.last4?.toLowerCase();
  const bank = parsed.bank?.toLowerCase();
  const matching = ownCurrency.filter((account) =>
    last4 ? account.name.toLowerCase().includes(last4) : bank ? account.name.toLowerCase().includes(bank) : false,
  );
  const account = matching.length === 1 ? matching[0] : ownCurrency.find((item) => item.id === defaultAccountId) ?? (ownCurrency.length === 1 ? ownCurrency[0] : undefined);
  const amount = parseAmountText(String(parsed.amount), "INR", "en-IN");
  return {
    title: parsed.merchant ?? "",
    kind: parsed.kind,
    currency: "INR",
    memo: sms,
    ...(account && amount !== null && amount > 0 ? { accountId: account.id, amount: String(amount) } : {}),
    ...(parsed.date ? { date: parsed.date } : {}),
  };
}
