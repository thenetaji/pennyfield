import {
  addDays,
  addMonths,
  keyToLocalMs,
  toDateKey,
  type DateKey,
} from "@pennyfield/dates";
import {
  currencySymbol,
  formatMoneyForSpeech,
  minorDigits,
} from "@pennyfield/money";
import { haptic } from "@pennyfield/theme";
import { AmountReadout, Input, ListGroup, ListRow, Text, showToast } from "@pennyfield/ui";
import { useRouter } from "expo-router";
import * as React from "react";
import { Alert, Keyboard, View } from "react-native";

import { useActions } from "@/data/actions";
import {
  useAccounts,
  useInvestment,
  useExpectedFlows,
  useSettings,
  useTodayKey,
} from "@/data/hooks";
import { ValidationError } from "@/db/errors";
import type { InvestmentInput } from "@/db/repos/investments";
import type { InvestmentPayoutSchedule, InvestmentType } from "@/db/schema";
import { AmountKeypad } from "@/features/entry/amount-keypad";
import { EntryLayout } from "@/features/entry/entry-layout";
import { FormRow, PickRow } from "@/features/entry/form-row";
import { useSheetHeader } from "@/features/entry/sheet-header";
import { useAmountEntry } from "@/features/entry/use-amount-entry";
import { DatePicker } from "@/features/transaction-form/date-picker";
import { PERIOD_MONTHS } from "@/lib/investments/returns";
import { TYPE_LABELS } from "@/lib/investments/tax";

import {
  parseMinor,
  parseRate,
  SCHEDULE_LABELS,
  SCHEDULES,
  TYPES,
} from "./format";

const PERIODIC = ["monthly", "quarterly", "half_yearly", "yearly"];
const minorText = (minor: number | null | undefined, digits: number) =>
  minor == null ? "" : String(minor / 10 ** digits);

/** Like parseMinor but allows a leading minus; 0 when empty, NaN when invalid. */
function parseSignedMinor(text: string, digits: number): number {
  const t = text.trim();
  return t.startsWith("-") ? -parseMinor(t.slice(1), digits) : parseMinor(t, digits);
}

const noon = (key: DateKey) => keyToLocalMs(key, 12);
const NONE = "none";

function TextRow({
  label,
  value,
  onChange,
  placeholder,
  focus,
  keyboardType,
  showSeparator,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  focus: { onFocus: () => void; onBlur: () => void };
  keyboardType?: "default" | "decimal-pad";
  showSeparator?: boolean;
}) {
  return (
    <FormRow label={label} showSeparator={showSeparator}>
      <Input
        variant="inline"
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? "Optional"}
        returnKeyType="done"
        keyboardType={keyboardType}
        accessibilityLabel={label}
        className="h-6 min-h-0 flex-1 py-0 text-right"
        {...focus}
      />
    </FormRow>
  );
}

/** Add or edit a deposit or bond: amount on the keypad, then where it came from and its terms. */
export function InvestmentForm({
  mode,
  investmentId,
}: {
  mode: "new" | "edit";
  investmentId?: string;
}) {
  const router = useRouter();
  const actions = useActions();
  const settings = useSettings();
  const today = useTodayKey();
  const accounts = useAccounts({ includeArchived: true });
  const detail = useInvestment(mode === "edit" ? investmentId : undefined);
  const source = detail?.investment;
  const { entered, flows } = useExpectedFlows(investmentId);

  const holdingId = settings.investments_account_id;
  const currency =
    source?.currency ??
    accounts.find((a) => a.id === holdingId)?.currency ??
    settings.display_currency;
  const digits = minorDigits(currency);

  const [amount, setAmount] = React.useState(source?.amount ?? 0);
  const [name, setName] = React.useState(source?.name ?? "");
  const [type, setType] = React.useState<InvestmentType>(source?.type ?? "bond");
  const [buyDate, setBuyDate] = React.useState<DateKey>(
    source?.buyDate ?? today,
  );
  const [maturityDate, setMaturityDate] = React.useState<DateKey>(
    source?.maturityDate ?? addMonths(today, 12),
  );
  const [rateText, setRateText] = React.useState(
    source?.rate != null ? String(source.rate) : "",
  );
  const [payout, setPayout] = React.useState<InvestmentPayoutSchedule>(
    source?.payout ?? "monthly",
  );
  const [fromId, setFromId] = React.useState<string>(
    mode === "edit"
      ? (source?.fromAccountId ?? NONE)
      : (accounts.find((a) => a.id === settings.default_account_id &&
        !a.archivedAt && a.id !== holdingId && a.currency === currency)?.id ?? NONE),
  );
  const [issuer, setIssuer] = React.useState(source?.issuer ?? "");
  const [platform, setPlatform] = React.useState(source?.platform ?? "");
  const [reference, setReference] = React.useState(source?.reference ?? "");
  const [rating, setRating] = React.useState(source?.rating ?? "");
  const [listed, setListed] = React.useState(source?.listed ?? true);
  const [note, setNote] = React.useState(source?.note ?? "");
  const [destination, setDestination] = React.useState<string | undefined>(
    source ? source.autoAccountId ?? NONE : undefined,
  );
  const [taxText, setTaxText] = React.useState(
    source?.withholdingPercent ? String(source.withholdingPercent) : "",
  );
  const [firstPayout, setFirstPayout] = React.useState<DateKey | null>(
    source?.firstPayoutDate ?? null,
  );
  const [couponText, setCouponText] = React.useState(
    minorText(source?.couponAmount, digits),
  );
  const [redemptionText, setRedemptionText] = React.useState(
    minorText(source?.redemptionAmount, digits),
  );
  const [unitsText, setUnitsText] = React.useState(
    source?.units != null ? String(source.units) : "",
  );
  const [faceText, setFaceText] = React.useState(
    minorText(source?.faceValue, digits),
  );
  const [priceText, setPriceText] = React.useState(
    minorText(source?.cleanPrice, digits),
  );
  const [accruedText, setAccruedText] = React.useState(
    minorText(source?.accruedAtBuy, digits),
  );
  const [more, setMore] = React.useState(false);
  const [keypadOpen, setKeypadOpen] = React.useState(mode === "new");
  const [textFocused, setTextFocused] = React.useState(false);
  const entry = useAmountEntry(digits, amount, setAmount);

  const rate = parseRate(rateText);
  const periodic = PERIODIC.includes(payout);
  const bond = type === "bond" || type === "gsec";
  const coupon = periodic || bond ? parseMinor(couponText, digits) : 0;
  const canPost = bond && !source?.closedOn &&
    (entered ? flows.some((f) => f.kind === "interest") : coupon > 0);
  const target = destination ?? fromId;
  const auto = canPost && target !== NONE;
  const withholding = auto ? parseRate(taxText) ?? 0 : 0;
  const first = firstPayout ?? addMonths(buyDate, PERIOD_MONTHS[payout] ?? 1);
  const redemption = parseMinor(redemptionText, digits);
  const bondFields = type !== "fd";
  const units = bondFields ? parseRate(unitsText) : null;
  const faceValue = bondFields ? parseMinor(faceText, digits) : 0;
  const cleanPrice = bondFields ? parseMinor(priceText, digits) : 0;
  const accruedAtBuy = bondFields ? parseSignedMinor(accruedText, digits) : 0;
  const fallbackName = issuer.trim() || TYPE_LABELS[type];
  const disabled =
    amount <= 0 ||
    Number.isNaN(rate) ||
    Number.isNaN(coupon) ||
    Number.isNaN(redemption) ||
    Number.isNaN(units) ||
    (units !== null && units <= 0) ||
    Number.isNaN(faceValue) ||
    Number.isNaN(cleanPrice) ||
    Number.isNaN(accruedAtBuy) ||
    !Number.isFinite(withholding) || withholding >= 100 ||
    (bond && !issuer.trim() && !name.trim()) ||
    maturityDate < buyDate ||
    (!entered && periodic && firstPayout !== null && (firstPayout <= buyDate || firstPayout > maturityDate));

  const close = () => {
    if (router.canDismiss()) router.dismiss();
    else if (router.canGoBack()) router.back();
    else router.replace("/investments");
  };

  const save = () => {
    if (disabled) {
      haptic("error");
      return;
    }
    const input: InvestmentInput = {
      name: name.trim() || fallbackName,
      type,
      issuer,
      platform,
      reference,
      rating,
      listed: type === "fd" ? false : listed,
      amount,
      rate,
      payout,
      buyDate,
      maturityDate,
      closedOn: source?.closedOn ?? null,
      autoAccountId: auto ? target : null,
      autoFrom: auto ? source?.autoFrom ?? today : null,
      withholdingPercent: withholding,
      fromAccountId: fromId === NONE ? null : fromId,
      firstPayoutDate: periodic ? (firstPayout ?? (first > maturityDate && maturityDate > buyDate ? maturityDate : null)) : null,
      couponAmount: coupon > 0 ? coupon : null,
      redemptionAmount: redemption > 0 ? redemption : null,
      units: units !== null && units > 0 ? units : null,
      faceValue: faceValue > 0 ? faceValue : null,
      cleanPrice: cleanPrice > 0 ? cleanPrice : null,
      accruedAtBuy: accruedText.trim() === "" || !bondFields ? null : accruedAtBuy,
      note,
    };
    try {
      if (mode === "edit" && investmentId) {
        actions.investments.update(investmentId, input);
      } else actions.investments.create(input);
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
    if (!investmentId) return;
    Alert.alert(
      "Delete investment",
      "Its payouts and the entries it added to your accounts are deleted too.",
      [
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            actions.investments.delete(investmentId);
            if (router.canDismiss()) router.dismissAll();
            router.replace("/investments");
          },
        },
        { text: "Cancel", style: "cancel" },
      ],
    );
  };

  const header = useSheetHeader({
    title: mode === "edit" ? "Edit investment" : bond ? "Add bond" : "New investment",
    onCancel: close,
    onSave: save,
    saveDisabled: disabled,
  });

  if (mode === "edit" && !source) return null;

  const accountOptions = [
    ...accounts
      .filter(
        (a) =>
          a.currency === currency &&
          a.id !== holdingId &&
          (!a.archivedAt || a.id === fromId),
      )
      .map((a) => ({ value: a.id, label: a.name })),
    { value: NONE, label: "Already invested" },
  ];
  const fromLabel =
    accountOptions.find((o) => o.value === fromId)?.label ?? "None";
  const focus = {
    onFocus: () => setTextFocused(true),
    onBlur: () => setTextFocused(false),
  };
  const showKeypad = keypadOpen && !textFocused;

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
        <View className="h-[92px] justify-center">
          <Text variant="footnote" tone="secondary" className="text-center">Total amount paid</Text>
          <AmountReadout
            symbol={currencySymbol(currency)}
            value={entry.view.display}
            expression={entry.view.expression}
            onPress={() => {
              Keyboard.dismiss();
              setTextFocused(false);
              setKeypadOpen(true);
            }}
            accessibilityLabel={`Amount invested, ${formatMoneyForSpeech(amount, currency, { sign: "none" })}`}
          />
        </View>
        <ListGroup header="Purchase" footer={fromId === NONE ? "No money will be deducted from an account." : undefined}>
          <PickRow
            label="Type"
            value={TYPE_LABELS[type]}
            options={TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))}
            selected={type}
            onSelect={setType}
          />
          <TextRow label={type === "fd" ? "Bank" : "Issuer"} value={issuer}
            onChange={(value) => {
              if (name === issuer) setName(value);
              setIssuer(value);
            }}
            placeholder={name || "Name"} focus={focus} />
          <PickRow label="Paid from" value={fromLabel} options={accountOptions}
            selected={fromId} onSelect={setFromId} />
          <FormRow label="Bought">
            <DatePicker value={noon(buyDate)} mode="date" display="compact"
              onChange={(ms) => setBuyDate(toDateKey(ms))} />
          </FormRow>
          <FormRow label="Matures">
            <DatePicker value={noon(maturityDate)} mode="date" display="compact"
              minimumDate={noon(buyDate)} onChange={(ms) => setMaturityDate(toDateKey(ms))} />
          </FormRow>
        </ListGroup>
        <ListGroup header="Payouts" footer={
          !entered && periodic && firstPayout && (firstPayout <= buyDate || firstPayout > maturityDate)
            ? "Choose a first payout after purchase and by maturity."
            : withholding >= 100 || !Number.isFinite(withholding)
              ? "Enter a withholding rate from 0 to less than 100%."
              : auto
                ? "Pennyfield records interest from today, less any tax you enter. Missed dates are added when you open the app. Check against your statement."
                : bond && !canPost && !source?.closedOn
                  ? "Enter the interest per payment or add an issuer schedule to enable automatic credits."
                  : undefined
        }>
          {entered ? (
            <ListRow label="Issuer schedule" value={`${flows.length} payments`} />
          ) : (
            <PickRow label="Interest paid" value={SCHEDULE_LABELS[payout]}
              options={SCHEDULES.filter((s) => !bond || s !== "cumulative" || s === payout)
                .map((s) => ({ value: s, label: SCHEDULE_LABELS[s] }))}
              selected={payout} onSelect={setPayout} />
          )}
          {!bond ? (
            <TextRow label="Annual rate" value={rateText} onChange={setRateText}
              placeholder="% a year" keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {!entered && periodic ? (
            <FormRow label="First payout">
              <DatePicker value={noon(first > maturityDate && !firstPayout ? maturityDate : first)}
                mode="date" display="compact" minimumDate={noon(addDays(buyDate, 1))}
                onChange={(ms) => setFirstPayout(toDateKey(ms))} />
            </FormRow>
          ) : null}
          {!entered && (periodic || bond) ? (
            <TextRow label="Interest per payout" value={couponText} onChange={setCouponText}
              placeholder={`${currencySymbol(currency)}0`} keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {!entered ? (
            <TextRow label={type === "fd" ? "Maturity amount" : "Principal back"}
              value={redemptionText} onChange={setRedemptionText}
              placeholder={units && faceValue ? "Face value" : "Amount paid"}
              keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {canPost ? (
            <PickRow label="Auto-credit to"
              value={accounts.find((a) => a.id === target && !a.archivedAt)?.name ?? "Off"}
              options={[...accountOptions.filter((o) => o.value !== NONE && !accounts.find((a) => a.id === o.value)?.archivedAt),
                { value: NONE, label: "Off" }]}
              selected={target} onSelect={setDestination} />
          ) : null}
          {auto ? (
            <TextRow label="Tax withheld" value={taxText} onChange={setTaxText}
              placeholder="0%" keyboardType="decimal-pad" focus={focus} />
          ) : null}
        </ListGroup>
        {more ? (
          <ListGroup header="Optional details">
            <ListRow label="Hide details" onPress={() => setMore(false)} />
            <TextRow label="Display name" value={name} onChange={setName}
              placeholder={fallbackName} focus={focus} />
            {bond ? (
              <TextRow label="Yield to maturity" value={rateText} onChange={setRateText}
                placeholder="% a year" keyboardType="decimal-pad" focus={focus} />
            ) : null}
            <TextRow
              label="Platform"
              value={platform}
              onChange={setPlatform}
              focus={focus}
            />
            <TextRow
              label={type === "fd" ? "FD number" : "ISIN"}
              value={reference}
              onChange={setReference}
              focus={focus}
            />
            {type === "fd" ? null : (
              <TextRow
                label="Rating"
                value={rating}
                onChange={setRating}
                focus={focus}
              />
            )}
            {type === "fd" ? null : (
              <ListRow
                label="Listed on an exchange"
                switchValue={listed}
                onSwitchChange={setListed}
              />
            )}
            {bondFields ? (
              <>
                <TextRow
                  label="Units"
                  value={unitsText}
                  onChange={setUnitsText}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Face value per unit"
                  value={faceText}
                  onChange={setFaceText}
                  placeholder={`${currencySymbol(currency)}0`}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Price paid per unit"
                  value={priceText}
                  onChange={setPriceText}
                  placeholder={`${currencySymbol(currency)}0`}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Accrued interest at purchase"
                  value={accruedText}
                  onChange={setAccruedText}
                  placeholder={`${currencySymbol(currency)}0`}
                  keyboardType="default"
                  focus={focus}
                />
              </>
            ) : null}
            <TextRow label="Note" value={note} onChange={setNote} focus={focus} />
          </ListGroup>
        ) : (
          <ListGroup>
            <ListRow label="More details" chevron onPress={() => setMore(true)} />
          </ListGroup>
        )}
        {mode === "edit" ? (
          <ListGroup>
            <ListRow
              label="Delete investment"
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
