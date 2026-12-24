import { parseAmountText } from "@pennyfield/money";
import type { FormParams } from "@/features/transaction-form/form";
import { normalizeTitle } from "@/db/repos/titleMemory";
import { parseBankSms } from "./parse";

type SmsAccount = { id: string; name: string; currency: string };

/** Supported alerts are INR amounts; never reinterpret one in a foreign account. */
export function bankSmsPrefill(sms: string, accounts: readonly SmsAccount[], defaultAccountId?: string | null, aliases: Readonly<Record<string, string>> = {}): FormParams {
  // Expo Router decodes a link once. Some Shortcuts pass already encoded text,
  // leaving one encoded layer in the route parameter.
  let message = sms;
  if (!parseBankSms(message) && /%[0-9a-f]{2}/i.test(message)) {
    try {
      const decoded = decodeURIComponent(message);
      if (parseBankSms(decoded)) message = decoded;
    } catch { /* Keep the original text for review. */ }
  }
  const parsed = parseBankSms(message);
  if (!parsed) return { memo: message };
  const ownCurrency = accounts.filter((account) => account.currency === "INR");
  const last4 = parsed.last4?.toLowerCase();
  const bank = parsed.bank?.toLowerCase();
  const named = (part?: string) => part ? ownCurrency.filter((account) => account.name.toLowerCase().includes(part)) : [];
  // Most accounts are named after the bank, without the number.
  const byNumber = named(last4);
  const matching = byNumber.length > 0 ? byNumber : named(bank);
  const account = matching.length === 1 ? matching[0] : ownCurrency.find((item) => item.id === defaultAccountId) ?? ownCurrency[0];
  const amount = parseAmountText(String(parsed.amount), "INR", "en-IN");
  const chosen = parsed.merchant ? aliases[normalizeTitle(parsed.merchant)] : undefined;
  return {
    title: chosen ?? parsed.merchant ?? "",
    ...(parsed.merchant ? { bankName: parsed.merchant } : {}),
    kind: parsed.kind,
    currency: "INR",
    memo: message,
    ...(account && amount !== null && amount > 0 ? { accountId: account.id, amount: String(amount) } : {}),
    ...(parsed.date ? { date: parsed.date } : {}),
  };
}
