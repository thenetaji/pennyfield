import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, View } from "react-native";

import { formatMoney } from "@pennyfield/money";
import { Amount, barRight, Card, HeaderButton, ListGroup, ListRow, OptionPicker, SectionHeader, Text } from "@pennyfield/ui";

import { bondPricing } from "@/lib/investments/bond-price";

import { InfoTip, type GlossaryKey } from "./info-tip";

import {
  useAccounts,
  useInvestment,
  useInvestmentInsights,
  useTaxContext,
} from "@/data/hooks";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { gainClass, TYPE_LABELS } from "@/lib/investments/tax";

import { dateLabel, GAIN_CLASS_LABELS, investmentLine, rateLabel, SCHEDULE_LABELS } from "./format";
import { PayoutList } from "./payout-list";

type Fact = { label: string; value: string | undefined; tip?: GlossaryKey; tone?: "income" | "expense" };

const BOND_PRICE_SHORT = new Set(["Units", "Face value", "Clean price"]);

/** One investment: what went in, what comes back and when, then the terms. */
export function InvestmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const money = useMoneyContext();
  const tax = useTaxContext();
  const accounts = useAccounts({ includeArchived: true });
  const detail = useInvestment(id);
  const insights = useInvestmentInsights();
  const [allPricing, setAllPricing] = React.useState(false);
  const [paymentMenuOpen, setPaymentMenuOpen] = React.useState(false);

  React.useEffect(() => {
    if (!detail && router.canGoBack()) router.back();
  }, [detail, router]);

  if (!detail) return <View className="flex-1 bg-bg" />;

  const inv = detail.investment;
  const decimals = money.showDecimals ? undefined : 0;
  const fmt = (minor: number) => formatMoney(minor, inv.currency, { locale: money.locale, sign: "none", decimals });
  const accountName = (accountId: string | null) => accounts.find((a) => a.id === accountId)?.name;
  const creditAccount = accounts.find((a) => a.id === inv.autoAccountId && !a.archivedAt);
  const open = detail.status !== "closed";
  const tdsLabel = tax.rules === "india" ? "TDS" : "Tax withheld";
  const r = insights.returns[inv.id];
  const pct = (v: number) => `${Number(v.toFixed(2))}%`;

  const payments = insights.payments.filter((p) => p.investmentId === id);
  const net = detail.totals.interest - detail.totals.tds;
  const outcome = open
    ? r && r.interestToCome > 0
      ? { text: `+${fmt(r.interestToCome)} interest remaining`, tone: "income" as const }
      : null
    : detail.gain !== null
      ? detail.gain < 0
        ? { text: `${fmt(-detail.gain)} capital loss`, tone: "expense" as const }
        : { text: `+${fmt(detail.gain)} capital gain`, tone: "income" as const }
      : null;

  const returns: Fact[] = r
    ? [
        {
          label: "Annualised return",
          tip: "xirr",
          value: r.xirr === null ? undefined : pct(r.xirr),
        },
        {
          label: "Accrued interest",
          value: open && r.accrued > 0 ? fmt(r.accrued) : undefined,
        },
        {
          label: "Estimated rate after tax",
          value:
            insights.taxRate !== null && inv.rate !== null ? pct(inv.rate * (1 - insights.taxRate / 100)) : undefined,
        },
        {
          label: "Maturity value",
          tip: "totalAtMaturity",
          value: open && r.expectedInterest > 0 ? fmt(r.totalAtMaturity) : undefined,
        },
      ]
    : [];

  const price = bondPricing(inv);
  const perUnit = (minor: number) => `${fmt(minor)} each`;
  const pricing: Fact[] = price
    ? [
        { label: "Units", value: String(price.units) },
        { label: "Face value", value: perUnit(price.faceValue), tip: "faceValue" },
        { label: "Clean price", value: perUnit(price.cleanPrice), tip: "cleanPrice" },
        {
          label: "Accrued interest",
          value:
            price.accrued === 0
              ? undefined
              : price.accrued > 0
                ? `${fmt(price.accrued)} paid`
                : `${fmt(-price.accrued)} received`,
          tip: "accrued",
        },
        { label: "Dirty price", value: perUnit(price.dirtyPrice), tip: "dirtyPrice" },
        {
          label: price.premium >= 0 ? "Premium paid" : "Discount",
          value:
            Math.abs(price.premium) < 100
              ? undefined
              : fmt(Math.abs(price.premium)),
          tip: "premium",
        },
      ]
    : [];

  const terms: Fact[] = [
    { label: "Type", value: TYPE_LABELS[inv.type], tip: "investmentType" },
    { label: inv.type === "fd" ? "Bank" : "Issuer", value: inv.issuer || undefined, tip: "issuer" },
    { label: "Platform", value: inv.platform || undefined, tip: "platform" },
    { label: inv.type === "fd" ? "FD number" : "ISIN", value: inv.reference || undefined, tip: "reference" },
    { label: "Rating", value: inv.rating || undefined, tip: "rating" },
    {
      label: inv.type === "fd" ? "Interest rate" : "Yield to maturity",
      value: rateLabel(inv.rate),
      tip: inv.type === "fd" ? "interestRate" : "ytm",
    },
    { label: "Interest payment", value: SCHEDULE_LABELS[inv.payout], tip: "payoutFrequency" },
    { label: "Purchase date", value: dateLabel(inv.buyDate), tip: "purchaseDate" },
    { label: "Maturity date", value: inv.maturityDate ? dateLabel(inv.maturityDate) : undefined, tip: "maturityDate" },
    { label: "Paid from", value: accountName(inv.fromAccountId), tip: "paidFrom" },
    { label: "Tax treatment", value: GAIN_CLASS_LABELS[gainClass(inv, tax.rules)] },
    {
      label: tdsLabel,
      value: detail.totals.tds > 0 ? fmt(detail.totals.tds) : undefined,
      tip: "tds",
    },
    { label: "Note", value: inv.note || undefined },
  ];
  const facts = (list: Fact[]) =>
    list
      .filter((f) => f.value !== undefined)
      .map((f, i) => <FactRow key={f.label} fact={f} first={i === 0} />);

  const record = (kind?: "sale") =>
    router.push({ pathname: "/investments/[id]/payout", params: kind ? { id: inv.id, kind } : { id: inv.id } });
  const edit = () => router.push({ pathname: "/investments/[id]/edit", params: { id: inv.id } });
  const canRecordSale = open && inv.type !== "fd";
  const paymentActions = [
    { value: "payment", label: "Record payment" },
    ...(canRecordSale ? [{ value: "sale", label: "Record sale" }] : []),
  ];
  const selectPaymentAction = (value: string | null) => {
    if (value) record(value === "sale" ? "sale" : undefined);
  };

  return (
    <ScrollView className="flex-1 bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="pb-24">
      <Stack.Screen
        options={{
          title: inv.name,
          ...barRight([
            { label: "Edit", accessibilityLabel: "Edit investment", onPress: edit },
            <HeaderButton
              symbol="ellipsis"
              label="Payment options"
              onPress={() => setPaymentMenuOpen(true)}
            />,
          ]),
          unstable_headerRightItems: () => [
            { type: "button", label: "Edit", accessibilityLabel: "Edit investment", onPress: edit },
            {
              type: "menu",
              label: "Payment options",
              icon: { type: "sfSymbol", name: "ellipsis" },
              menu: {
                items: paymentActions.map(({ label, value }) => ({
                  type: "action" as const,
                  label,
                  onPress: () => selectPaymentAction(value),
                })),
              },
            },
          ],
        }}
      />

      <View className="px-5 pt-4">
        <Text variant="subhead" tone={detail.status === "due" ? "warning" : "secondary"}>
          {investmentLine(detail)}
        </Text>
        <Amount value={fmt(inv.amount)} variant="hero" className="mt-1" />
        {outcome ? (
          <Text variant="subhead" tone={outcome.tone} numeric className="mt-2">
            {outcome.text}
          </Text>
        ) : null}
        {net !== 0 ? (
          <Text variant="footnote" tone="secondary" className="mt-2">Net interest received · {fmt(net)}</Text>
        ) : null}
      </View>

      <PayoutList rows={payments} fmt={fmt} single />
      <SectionHeader title="Payment settings" />
      <ListGroup>
        <ListRow
          label="Payment schedule"
          labelInfo={<InfoTip term="schedule" />}
          chevron
          onPress={() => router.push({ pathname: "/investments/[id]/schedule", params: { id } })}
        />
        {open && (inv.type === "bond" || inv.type === "gsec") ? (
          <ListRow label="Automatic credit" labelInfo={<InfoTip term="autoCredit" />} chevron
            value={creditAccount?.name ?? (inv.autoAccountId ? "Check account" : "Off")}
            onPress={edit} />
        ) : null}
      </ListGroup>
      {returns.some((f) => f.value !== undefined) ? (
        <>
          <SectionHeader title="Returns" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">{facts(returns)}</Card>
        </>
      ) : null}

      {price ? (
        <>
          <SectionHeader
            title="Bond price"
            actionLabel={allPricing ? "Less" : "See all"}
            onAction={() => setAllPricing((v) => !v)}
          />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {facts(allPricing ? pricing : pricing.filter((f) => BOND_PRICE_SHORT.has(f.label)))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Details" />
      <Card className="mx-4 overflow-hidden rounded-[20px] p-0">{facts(terms)}</Card>
      <OptionPicker
        visible={paymentMenuOpen}
        title="Payment options"
        options={paymentActions}
        selected={null}
        onSelect={selectPaymentAction}
        onClose={() => setPaymentMenuOpen(false)}
      />
    </ScrollView>
  );
}

/** Label (with its explanation, when there is one) on the left, value on the right. */
function FactRow({ fact, first }: { fact: Fact; first: boolean }) {
  return (
    <View className={`min-h-[48px] flex-row items-center gap-3 px-4 py-3 ${first ? "" : "border-t border-border"}`}>
      <View className="flex-1 flex-row items-center gap-1.5">
        <Text variant="callout">{fact.label}</Text>
        {fact.tip ? <InfoTip term={fact.tip} /> : null}
      </View>
      <Text variant="callout" tone={fact.tone ?? "secondary"} numeric className="max-w-[60%] text-right">
        {fact.value}
      </Text>
    </View>
  );
}
