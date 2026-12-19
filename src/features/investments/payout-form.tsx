import { keyToLocalMs, toDateKey, type DateKey } from "@pennyfield/dates";
import {
  currencySymbol,
  formatMoneyForSpeech,
  formatMoney,
  minorDigits,
} from "@pennyfield/money";
import { haptic } from "@pennyfield/theme";
import {
  AmountReadout,
  Input,
  ListGroup,
  ListRow,
  SegmentedControl,
  Text,
  showToast,
} from "@pennyfield/ui";
import { useRouter } from "expo-router";
import * as React from "react";
import { Keyboard, View } from "react-native";

import { useActions } from "@/data/actions";
import {
  useAccounts,
  useInvestment,
  useExpectedFlows,
  useSettings,
  useTaxContext,
  useTodayKey,
} from "@/data/hooks";
import { ValidationError } from "@/db/errors";
import type { PayoutInput } from "@/db/repos/investments";
import type { PayoutKind } from "@/db/schema";
import { AmountKeypad } from "@/features/entry/amount-keypad";
import { EntryLayout } from "@/features/entry/entry-layout";
import { FormRow, PickRow } from "@/features/entry/form-row";
import { useSheetHeader } from "@/features/entry/sheet-header";
import { useAmountEntry } from "@/features/entry/use-amount-entry";
import { DatePicker } from "@/features/transaction-form/date-picker";

import { pendingFlows, saleInterest, withholding } from "@/lib/investments/payouts";
import { redemptionOf } from "@/lib/investments/returns";
import { parseMinor } from "./format";
import { InfoTip } from "./info-tip";

const KINDS: readonly PayoutKind[] = [
  "interest",
  "principal",
  "maturity",
  "sale",
];
const KIND_LABELS: Record<PayoutKind, string> = {
  interest: "Interest",
  principal: "Principal",
  maturity: "Maturity",
  sale: "Sale",
};
const NONE = "none";

const toText = (minor: number, digits: number) =>
  minor === 0 ? "" : String(minor / 10 ** digits);

/** A payment received from an investment: interest, principal, maturity or a sale. */
export function PayoutForm({
  investmentId,
  payoutId,
  startKind,
  dueDate,
}: {
  investmentId: string;
  payoutId?: string;
  startKind?: PayoutKind;
  dueDate?: DateKey;
}) {
  const router = useRouter();
  const actions = useActions();
  const settings = useSettings();
  const today = useTodayKey();
  const tax = useTaxContext();
  const accounts = useAccounts({ includeArchived: true });
  const detail = useInvestment(investmentId);
  const inv = detail?.investment;
  const source = payoutId
    ? detail?.payouts.find((p) => p.id === payoutId)
    : undefined;

  const currency = inv?.currency ?? settings.display_currency;
  const digits = minorDigits(currency);
  const { flows, entered } = useExpectedFlows(investmentId);
  const payouts = detail?.payouts ?? [];
  const linked = source && payouts.find((p) => p.saleId === source.id);
  const principalBack = (detail?.totals.principalBack ?? 0) -
    (source && source.kind !== "interest" ? source.gross : 0);
  const left = inv ? inv.amount - principalBack : 0;
  const maturity = inv ? Math.max(0, redemptionOf(inv) - principalBack) : 0;
  const due = !!inv?.maturityDate && inv.maturityDate <= today && !inv.closedOn;
  const scheduled = inv && dueDate && dueDate <= today
    ? pendingFlows({ ...inv, schedule: flows }, payouts).find((f) =>
        f.dateKey === dueDate && f.kind === (startKind === "interest" ? "interest" : "principal"))
    : undefined;
  const initialKind = source?.kind ?? startKind ?? (due ? "maturity" : "interest");
  const [kind, setKind] = React.useState<PayoutKind>(initialKind);
  const [gross, setGross] = React.useState(
    source ? source.gross + (linked?.gross ?? 0) :
      scheduled?.amount ?? (initialKind === "maturity" ? maturity : 0),
  );
  const [tdsText, setTdsText] = React.useState(
    toText(source?.tds ?? (scheduled && inv ? withholding(scheduled.amount, inv.withholdingPercent) : 0), digits),
  );
  const [dateKey, setDateKey] = React.useState<DateKey>(
    source?.dateKey ?? scheduled?.dateKey ?? (initialKind === "maturity" && due && inv?.maturityDate ? inv.maturityDate : today),
  );
  const [accountId, setAccountId] = React.useState<string>(() => {
    if (source) return source.accountId ?? NONE;
    return [inv?.autoAccountId, inv?.fromAccountId, settings.default_account_id].find((id) =>
      accounts.some((a) => a.id === id && !a.archivedAt && a.currency === currency &&
        a.id !== settings.investments_account_id)) ?? NONE;
  });
  const [interestText, setInterestText] = React.useState<string | null>(
    source ? toText(linked?.gross ?? 0, digits) : null,
  );
  const bondSale = kind === "sale" && (inv?.type === "bond" || inv?.type === "gsec");
  const estimate = bondSale && inv && (inv.couponAmount || entered)
    ? saleInterest(inv, flows, payouts, dateKey) : 0;
  const interest = !bondSale ? 0 : interestText === null ? estimate : parseMinor(interestText, digits);
  const gain = gross - interest - left;
  const fmt = (n: number) => formatMoney(n, currency, { sign: "none" });
  const [note, setNote] = React.useState(source?.note ?? "");
  const [keypadOpen, setKeypadOpen] = React.useState(!payoutId);
  const [textFocused, setTextFocused] = React.useState(false);
  const entry = useAmountEntry(digits, gross, setGross);

  const tds = kind === "interest" ? parseMinor(tdsText, digits) : 0;
  const disabled = gross <= 0 || !Number.isFinite(tds) || tds >= gross ||
    !Number.isFinite(interest) || interest >= gross || dateKey > today || (inv && dateKey < inv.buyDate);

  const close = () => {
    if (router.canDismiss()) router.dismiss();
    else if (router.canGoBack()) router.back();
  };

  const save = () => {
    if (disabled) {
      haptic("error");
      return;
    }
    const input: PayoutInput = {
      kind,
      dateKey,
      gross,
      tds,
      includedInterest: interest,
      accountId: accountId === NONE ? null : accountId,
      note,
    };
    try {
      if (payoutId) actions.investments.updatePayout(payoutId, input);
      else actions.investments.addPayout(investmentId, input);
    } catch (error) {
      haptic("error");
      if (error instanceof ValidationError) {
        showToast({ message: error.message, haptic: "warning" });
        return;
      }
      throw error;
    }
    haptic("success");
    close();
  };

  const remove = () => {
    if (!payoutId) return;
    actions.investments.deletePayout(payoutId);
    close();
  };

  const header = useSheetHeader({
    title: payoutId ? "Edit payment" : startKind === "sale" ? "Record sale" : "Record payment",
    onCancel: close,
    onSave: save,
    saveDisabled: disabled,
  });

  if (!inv || (payoutId && !source)) return null;

  const accountOptions = [
    ...accounts
      .filter(
        (a) =>
          a.currency === currency &&
          a.id !== settings.investments_account_id &&
          (!a.archivedAt || a.id === accountId),
      )
      .map((a) => ({ value: a.id, label: a.name })),
    { value: NONE, label: "None" },
  ];
  const kinds = inv.type === "fd" ? KINDS.filter((k) => k !== "sale") : KINDS;
  const showKeypad = keypadOpen && !textFocused;
  const focus = {
    onFocus: () => setTextFocused(true),
    onBlur: () => setTextFocused(false),
  };

  return (
    <>
      {header}
      <EntryLayout
        keypad={
          showKeypad ? (
            <AmountKeypad entry={entry} digits={digits} onSave={save} />
          ) : null
        }
      >
        {startKind || source ? null : <View className="px-4">
          <View className="flex-row items-center gap-1.5 px-1 pb-2">
            <Text variant="footnote" tone="secondary">Payment type</Text>
            <InfoTip term="payoutTypes" size={13} />
          </View>
          <SegmentedControl
            values={kinds.map((k) => KIND_LABELS[k])}
            selectedIndex={Math.max(0, kinds.indexOf(kind))}
            onChange={(index) => {
              const next = kinds[index] ?? "interest";
              setKind(next);
              const value = next === "maturity" ? maturity : 0;
              entry.reset(digits, value);
              setGross(value);
            }}
            accessibilityLabel="Payment type"
          />
        </View>}
        <View className="h-[92px] justify-center">
          <Text variant="footnote" tone="secondary" className="text-center">
            {kind === "sale" ? "Sale proceeds" :
              kind === "interest" ? "Interest received (gross)" :
                kind === "maturity" ? "Principal at maturity" : "Principal received"}
          </Text>
          <AmountReadout
            symbol={currencySymbol(currency)}
            value={entry.view.display}
            expression={entry.view.expression}
            onPress={() => {
              Keyboard.dismiss();
              setTextFocused(false);
              setKeypadOpen(true);
            }}
            accessibilityLabel={`${kind === "interest" ? "Gross interest" : "Amount"}, ${formatMoneyForSpeech(gross, currency, { sign: "none" })}`}
          />
        </View>
        {bondSale ? (
          <ListGroup header="Sale details" footer={
            !Number.isFinite(interest) || (gross > 0 && interest >= gross)
              ? "Interest must be less than total proceeds."
              : undefined
          }>
            <FormRow label="Interest included" info={<InfoTip term="saleInterest" />}>
              <Input variant="inline" value={interestText ?? toText(estimate, digits)}
                onChangeText={setInterestText} placeholder={`${currencySymbol(currency)}0`}
                keyboardType="decimal-pad" accessibilityLabel="Interest included in sale"
                className="h-6 min-h-0 flex-1 py-0 text-right" {...focus} />
            </FormRow>
            {estimate > 0 ? <ListRow label={interestText === null ? "Estimate from schedule" : "Use estimate"}
              value={fmt(estimate)} onPress={() => setInterestText(null)} /> : null}
            {gross > interest ? <ListRow label="Principal" value={fmt(gross - interest)} /> : null}
            {gross > interest ? <ListRow label={gain < 0 ? "Capital loss" : "Capital gain"} value={fmt(Math.abs(gain))} /> : null}
          </ListGroup>
        ) : null}
        <ListGroup
          footer={
            dateKey > today || dateKey < inv.buyDate ? "Date must be between purchase date and today." :
            accountId === NONE ? "Select an account to credit the payment." :
            kind === "sale" ? "Saving closes this holding." :
            undefined
          }
        >
          {kind === "interest" ? (
            <FormRow label={tax.rules === "india" ? "TDS" : "Tax withheld"} info={<InfoTip term="tds" />}>
              <Input
                variant="inline"
                value={tdsText}
                onChangeText={setTdsText}
                placeholder={`${currencySymbol(currency)}0`}
                keyboardType="decimal-pad"
                returnKeyType="done"
                accessibilityLabel="Tax withheld"
                className="h-6 min-h-0 flex-1 py-0 text-right"
                {...focus}
              />
            </FormRow>
          ) : null}
          <FormRow label={kind === "sale" ? "Settlement date" : "Payment date"} info={<InfoTip term="paymentDate" />}>
            <DatePicker
              value={keyToLocalMs(dateKey, 12)}
              minimumDate={keyToLocalMs(inv.buyDate, 12)}
              mode="date"
              display="compact"
              onChange={(ms) => setDateKey(toDateKey(ms))}
            />
          </FormRow>
          <PickRow
            label="Account"
            info={<InfoTip term="paidInto" />}
            value={
              accountOptions.find((o) => o.value === accountId)?.label ?? "None"
            }
            options={accountOptions}
            selected={accountId}
            onSelect={setAccountId}
          />
          <FormRow label="Note">
            <Input
              variant="inline"
              value={note}
              onChangeText={setNote}
              placeholder="Optional"
              returnKeyType="done"
              accessibilityLabel="Note"
              className="h-6 min-h-0 flex-1 py-0 text-right"
              {...focus}
            />
          </FormRow>
        </ListGroup>
        {payoutId ? (
          <ListGroup>
            <ListRow
              label={kind === "sale" ? "Delete sale and reopen holding" : "Delete payment"}
              destructive
              centered
              onPress={remove}
            />
          </ListGroup>
        ) : null}
      </EntryLayout>
    </>
  );
}
