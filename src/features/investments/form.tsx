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
import { InfoTip } from "./info-tip";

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
  info,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  focus: { onFocus: () => void; onBlur: () => void };
  keyboardType?: "default" | "decimal-pad";
  showSeparator?: boolean;
  info?: React.ReactNode;
}) {
  return (
    <FormRow label={label} info={info} showSeparator={showSeparator}>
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
      "Its payments and linked account entries will also be deleted.",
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
    title: mode === "edit" ? "Edit investment" : bond ? "Add bond" : "Add investment",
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
          <Text variant="footnote" tone="secondary" className="text-center">Amount invested</Text>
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
        <ListGroup header="Investment">
          <PickRow
            label="Type"
            info={<InfoTip term="investmentType" />}
            value={TYPE_LABELS[type]}
            options={TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))}
            selected={type}
            onSelect={setType}
          />
          <TextRow label={type === "fd" ? "Bank" : "Issuer"} info={<InfoTip term="issuer" />} value={issuer}
            onChange={(value) => {
              if (name === issuer) setName(value);
              setIssuer(value);
            }}
            placeholder={name || "Name"} focus={focus} />
          <PickRow label="Paid from" info={<InfoTip term="paidFrom" />} value={fromLabel} options={accountOptions}
            selected={fromId} onSelect={setFromId} />
          <FormRow label="Purchase date" info={<InfoTip term="purchaseDate" />}>
            <DatePicker value={noon(buyDate)} mode="date" display="compact"
              onChange={(ms) => setBuyDate(toDateKey(ms))} />
          </FormRow>
          <FormRow label="Maturity date" info={<InfoTip term="maturityDate" />}>
            <DatePicker value={noon(maturityDate)} mode="date" display="compact"
              minimumDate={noon(buyDate)} onChange={(ms) => setMaturityDate(toDateKey(ms))} />
          </FormRow>
        </ListGroup>
        <ListGroup header="Payments" footer={
          !entered && periodic && firstPayout && (firstPayout <= buyDate || firstPayout > maturityDate)
            ? "First payment must be after purchase and by maturity."
            : withholding >= 100 || !Number.isFinite(withholding)
              ? "Enter a withholding rate below 100%."
              : bond && !canPost && !source?.closedOn
                ? "Enter interest per payment or a schedule to enable automatic credits."
                : undefined
        }>
          {entered ? (
            <ListRow label="Issuer schedule" value={`${flows.length} payments`} />
          ) : (
            <PickRow label="Interest payment" info={<InfoTip term="payoutFrequency" />}
              value={SCHEDULE_LABELS[payout]}
              options={SCHEDULES.filter((s) => !bond || s !== "cumulative" || s === payout)
                .map((s) => ({ value: s, label: SCHEDULE_LABELS[s] }))}
              selected={payout} onSelect={setPayout} />
          )}
          {!bond ? (
            <TextRow label="Interest rate" info={<InfoTip term="interestRate" />} value={rateText} onChange={setRateText}
              placeholder="% per year" keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {!entered && periodic ? (
            <FormRow label="First payment" info={<InfoTip term="firstPayout" />}>
              <DatePicker value={noon(first > maturityDate && !firstPayout ? maturityDate : first)}
                mode="date" display="compact" minimumDate={noon(addDays(buyDate, 1))}
                onChange={(ms) => setFirstPayout(toDateKey(ms))} />
            </FormRow>
          ) : null}
          {!entered && (periodic || bond) ? (
            <TextRow label="Interest per payment" info={<InfoTip term="interestPerPayout" />} value={couponText} onChange={setCouponText}
              placeholder={`${currencySymbol(currency)}0`} keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {!entered ? (
            <TextRow label={type === "fd" ? (periodic ? "Principal at maturity" : "Maturity value") : "Principal at maturity"}
              info={<InfoTip term="maturityValue" />}
              value={redemptionText} onChange={setRedemptionText}
              placeholder={units && faceValue ? "Face value" : "Amount invested"}
              keyboardType="decimal-pad" focus={focus} />
          ) : null}
          {canPost ? (
            <PickRow label="Credit to" info={<InfoTip term="autoCredit" />}
              value={accounts.find((a) => a.id === target && !a.archivedAt)?.name ?? "Off"}
              options={[...accountOptions.filter((o) => o.value !== NONE && !accounts.find((a) => a.id === o.value)?.archivedAt),
                { value: NONE, label: "Off" }]}
              selected={target} onSelect={setDestination} />
          ) : null}
          {auto ? (
            <TextRow label="Tax withheld" info={<InfoTip term="tds" />} value={taxText} onChange={setTaxText}
              placeholder="0%" keyboardType="decimal-pad" focus={focus} />
          ) : null}
        </ListGroup>
        {more ? (
          <ListGroup header="Additional details">
            <ListRow label="Hide details" onPress={() => setMore(false)} />
            <TextRow label="Display name" value={name} onChange={setName}
              placeholder={fallbackName} focus={focus} />
            {bond ? (
              <TextRow label="Yield to maturity" info={<InfoTip term="ytm" />} value={rateText} onChange={setRateText}
                placeholder="% per year" keyboardType="decimal-pad" focus={focus} />
            ) : null}
            <TextRow
              label="Platform"
              info={<InfoTip term="platform" />}
              value={platform}
              onChange={setPlatform}
              focus={focus}
            />
            <TextRow
              label={type === "fd" ? "FD number" : "ISIN"}
              info={<InfoTip term="reference" />}
              value={reference}
              onChange={setReference}
              focus={focus}
            />
            {type === "fd" ? null : (
              <TextRow
                label="Rating"
                info={<InfoTip term="rating" />}
                value={rating}
                onChange={setRating}
                focus={focus}
              />
            )}
            {type === "fd" ? null : (
              <ListRow
                label="Listed on an exchange"
                labelInfo={<InfoTip term="listed" />}
                switchValue={listed}
                onSwitchChange={setListed}
              />
            )}
            {bondFields ? (
              <>
                <TextRow
                  label="Units"
                  info={<InfoTip term="units" />}
                  value={unitsText}
                  onChange={setUnitsText}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Face value per unit"
                  info={<InfoTip term="faceValue" />}
                  value={faceText}
                  onChange={setFaceText}
                  placeholder={`${currencySymbol(currency)}0`}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Price paid per unit"
                  info={<InfoTip term="cleanPrice" />}
                  value={priceText}
                  onChange={setPriceText}
                  placeholder={`${currencySymbol(currency)}0`}
                  keyboardType="decimal-pad"
                  focus={focus}
                />
                <TextRow
                  label="Accrued interest at purchase"
                  info={<InfoTip term="accrued" />}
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
