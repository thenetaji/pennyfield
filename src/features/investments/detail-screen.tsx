import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, View } from "react-native";

import { addMonths, diffDays, monthShort, parseKey } from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { useTokens } from "@pennyfield/theme";
import { Amount, barRight, Button, Card, ListRow, Pressable, SectionHeader, Text } from "@pennyfield/ui";

import { bondPricing } from "@/lib/investments/bond-price";

import { InfoTip, type GlossaryKey } from "./info-tip";

import {
  useAccounts,
  useExpectedFlows,
  useInvestment,
  useInvestmentInsights,
  useTaxContext,
  useTodayKey,
} from "@/data/hooks";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { endDate, gainClass, PAYOUT_KIND_LABELS, TYPE_LABELS } from "@/lib/investments/tax";

import { dateLabel, GAIN_CLASS_LABELS, investmentLine, rateLabel, SCHEDULE_LABELS } from "./format";
import { Hairline } from "./investments-screen";

type Fact = { label: string; value: string | undefined; tip?: GlossaryKey; tone?: "income" | "expense" };

const SHOWN_PAYOUTS = 3;
const BOND_PRICE_SHORT = new Set(["Units", "Clean price", "Premium paid", "Discount"]);

/** One investment: what went in, what comes back and when, then the terms. */
export function InvestmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const money = useMoneyContext();
  const tax = useTaxContext();
  const today = useTodayKey();
  const accounts = useAccounts({ includeArchived: true });
  const detail = useInvestment(id);
  const insights = useInvestmentInsights();
  const { colors } = useTokens();
  const { flows } = useExpectedFlows(id);
  const [allPayouts, setAllPayouts] = React.useState(false);
  const [allPricing, setAllPricing] = React.useState(false);

  React.useEffect(() => {
    if (!detail && router.canGoBack()) router.back();
  }, [detail, router]);

  if (!detail) return <View className="flex-1 bg-bg" />;

  const inv = detail.investment;
  const decimals = money.showDecimals ? undefined : 0;
  const fmt = (minor: number) => formatMoney(minor, inv.currency, { locale: money.locale, sign: "none", decimals });
  const accountName = (accountId: string | null) => accounts.find((a) => a.id === accountId)?.name;
  const end = endDate(inv);
  const open = detail.status !== "closed";
  const tdsLabel = tax.rules === "india" ? "TDS" : "Tax withheld";
  const r = insights.returns[inv.id];
  const pct = (v: number) => `${Number(v.toFixed(2))}%`;

  const tdsRate = tax.rules === "india" ? 0.1 : 0;
  const lines = scheduleLines(flows, detail.payouts, tdsRate);
  const ahead = lines.filter((l) => !l.received);
  const shown = allPayouts ? lines : (ahead.length > 0 ? ahead : lines.slice(-SHOWN_PAYOUTS)).slice(0, SHOWN_PAYOUTS);
  const paid = lines.length - ahead.length;

  const outcome = open
    ? r && r.interestToCome > 0
      ? { text: `+${fmt(r.interestToCome)} to come`, tone: "income" as const }
      : null
    : detail.gain !== null
      ? detail.gain < 0
        ? { text: `${fmt(-detail.gain)} lost`, tone: "expense" as const }
        : { text: `+${fmt(detail.gain)} earned`, tone: "income" as const }
      : null;
  const progress = open && end ? termProgress(inv.buyDate, end, today) : null;

  const returns: Fact[] = r
    ? [
        {
          label: "Actual return",
          tip: "xirr",
          value: r.xirr === null ? undefined : pct(r.xirr),
        },
        {
          label: "Earned so far",
          value: open && r.accrued > 0 ? fmt(r.accrued) : undefined,
        },
        {
          label: "Rate after tax",
          value:
            insights.taxRate !== null && inv.rate !== null ? pct(inv.rate * (1 - insights.taxRate / 100)) : undefined,
        },
        {
          label: "You get back",
          value: r.expectedInterest > 0 ? fmt(r.totalAtMaturity) : undefined,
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
              ? "None"
              : `${price.premium > 0 ? "−" : "+"}${fmt(Math.abs(price.premium))}`,
          tip: "premium",
        },
      ]
    : [];

  const terms: Fact[] = [
    { label: "Type", value: TYPE_LABELS[inv.type] },
    { label: inv.type === "fd" ? "Bank" : "Issuer", value: inv.issuer || undefined },
    { label: "Platform", value: inv.platform || undefined },
    { label: inv.type === "fd" ? "FD number" : "ISIN", value: inv.reference || undefined },
    { label: "Rating", value: inv.rating || undefined },
    {
      label: inv.type === "fd" ? "Rate" : "Yield (YTM)",
      value: rateLabel(inv.rate),
      tip: inv.type === "fd" ? undefined : "ytm",
    },
    { label: "Interest paid", value: SCHEDULE_LABELS[inv.payout] },
    { label: "Bought", value: dateLabel(inv.buyDate) },
    { label: "Matures", value: inv.maturityDate ? dateLabel(inv.maturityDate) : undefined },
    { label: "Paid from", value: accountName(inv.fromAccountId) },
    { label: "Taxed as", value: GAIN_CLASS_LABELS[gainClass(inv, tax.rules)] },
    {
      label: `${tdsLabel} so far`,
      value: detail.totals.tds > 0 ? fmt(detail.totals.tds) : undefined,
    },
    { label: "Note", value: inv.note || undefined },
  ];
  const facts = (list: Fact[]) =>
    list
      .filter((f) => f.value !== undefined)
      .map((f, i) => <FactRow key={f.label} fact={f} first={i === 0} />);

  const record = (kind?: "sale") =>
    router.push({ pathname: "/investments/[id]/payout", params: kind ? { id: inv.id, kind } : { id: inv.id } });

  return (
    <ScrollView className="flex-1 bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="pb-24">
      <Stack.Screen
        options={{
          title: inv.name,
          ...barRight({
            label: "Edit",
            accessibilityLabel: "Edit investment",
            onPress: () => router.push({ pathname: "/investments/[id]/edit", params: { id: inv.id } }),
          }),
        }}
      />

      <View className="px-5 pt-4">
        <Text variant="subhead" tone={detail.status === "due" ? "warning" : "secondary"}>
          {investmentLine(detail, null)}
        </Text>
        <Amount value={fmt(inv.amount)} variant="hero" className="mt-1" />
        {outcome ? (
          <Text variant="subhead" tone={outcome.tone} numeric className="mt-2">
            {outcome.text}
          </Text>
        ) : null}
        {progress ? (
          <View className="mt-5">
            <View className="h-1 overflow-hidden rounded-full" style={{ backgroundColor: colors.fill }}>
              <View
                className="h-full rounded-full"
                style={{ width: `${Math.max(2, progress.share * 100)}%`, backgroundColor: colors.text }}
              />
            </View>
            <View className="mt-2 flex-row justify-between">
              <Text variant="caption" tone="tertiary" numeric>
                {dateLabel(inv.buyDate)}
              </Text>
              <Text variant="caption" tone="tertiary" numeric>
                {progress.left}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      <View className="mt-6 flex-row gap-2 px-4">
        <Button variant="secondary" size="sm" className="rounded-full" onPress={() => record()}>
          <Text variant="subhead" className="font-medium">
            Add payout
          </Text>
        </Button>
        {open ? (
          <Button variant="secondary" size="sm" className="rounded-full" onPress={() => record("sale")}>
            <Text variant="subhead" className="font-medium">
              Sold early
            </Text>
          </Button>
        ) : null}
      </View>

      {lines.length > 0 ? (
        <>
          <SectionHeader
            title={ahead.length > 0 && !allPayouts ? "Next payouts" : "Payouts"}
            actionLabel={lines.length > shown.length || allPayouts ? (allPayouts ? "Less" : "See all") : undefined}
            onAction={() => setAllPayouts((v) => !v)}
          />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {shown.map((l, i) => (
              <View key={`${l.dateKey}${l.kind}`} className="min-h-[58px] flex-row items-center gap-3 px-4 py-3">
                {i > 0 ? <Hairline inset={16} /> : null}
                <View className="min-w-0 flex-1">
                  <Text variant="callout" numeric className="font-medium tracking-[-0.2px]">
                    {payoutDate(l.dateKey, today)}
                  </Text>
                  <Text variant="footnote" tone="secondary" className="mt-[3px]">
                    {[l.kind === "interest" ? "Interest" : "Your money back", l.received ? "Received" : undefined]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Text
                  variant="callout"
                  tone={l.received ? "secondary" : "default"}
                  numeric
                  className="font-semibold tracking-[-0.2px]"
                >
                  {`+${fmt(l.net)}`}
                </Text>
              </View>
            ))}
          </Card>
          <Text variant="footnote" tone="secondary" className="px-8 pt-2">
            {[
              paid > 0 ? `${paid} of ${lines.length} paid` : `${lines.length} ${lines.length === 1 ? "payout" : "payouts"}`,
              tdsRate > 0 ? `after ${Math.round(tdsRate * 100)}% ${tdsLabel}` : undefined,
            ]
              .filter(Boolean)
              .join(", ")}
          </Text>
        </>
      ) : null}

      {returns.some((f) => f.value !== undefined) ? (
        <>
          <SectionHeader title="Returns" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">{facts(returns)}</Card>
        </>
      ) : null}

      {detail.payouts.length > 0 ? (
        <>
          <SectionHeader title="Recorded" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {detail.payouts.map((p, i) => (
              <Pressable
                key={p.id}
                role="button"
                scale={0.98}
                onPress={() =>
                  router.push({ pathname: "/investments/[id]/payout", params: { id: inv.id, payoutId: p.id } })
                }
                className="min-h-[58px] flex-row items-center gap-3 px-4 py-3"
              >
                {i > 0 ? <Hairline inset={16} /> : null}
                <View className="min-w-0 flex-1">
                  <Text variant="callout" className="font-medium tracking-[-0.2px]">
                    {PAYOUT_KIND_LABELS[p.kind]}
                  </Text>
                  <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
                    {[dateLabel(p.dateKey), p.tds > 0 ? `${tdsLabel} ${fmt(p.tds)}` : undefined, accountName(p.accountId)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
                  {fmt(p.gross)}
                </Text>
              </Pressable>
            ))}
          </Card>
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
          <Text variant="footnote" tone="secondary" className="px-8 pt-2">
            {Math.abs(price.premium) < 100
              ? "You paid face value, so nothing is lost or gained on the price."
              : price.premium > 0
                ? `At the end you get ${fmt(price.faceTotal)} back, ${fmt(price.premium)} less than the ${fmt(price.cleanTotal)} you paid for the bonds. Your yield already counts this.`
                : `At the end you get ${fmt(price.faceTotal)} back, ${fmt(-price.premium)} more than the ${fmt(price.cleanTotal)} you paid for the bonds.`}
          </Text>
        </>
      ) : null}

      <SectionHeader title="Details" />
      <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
        {facts(terms)}
        <View className="border-t border-border">
          <ListRow
            label="Payout schedule"
            chevron
            onPress={() => router.push({ pathname: "/investments/[id]/schedule", params: { id: inv.id } })}
          />
        </View>
      </Card>
    </ScrollView>
  );
}

type Line = {
  dateKey: string;
  kind: "interest" | "principal";
  gross: number;
  net: number;
  received: boolean;
};

const MATCH_DAYS = 7;

/** Expected payouts, with the recorded payout swapped in where one landed near the expected date. */
function scheduleLines(
  flows: readonly { dateKey: string; kind: "interest" | "principal"; amount: number }[],
  payouts: readonly { dateKey: string; kind: string; gross: number; tds: number }[],
  tdsRate: number,
): Line[] {
  const used = new Set<number>();
  return flows.map((f) => {
    const hit = payouts.findIndex(
      (p, i) =>
        !used.has(i) &&
        (p.kind === "interest") === (f.kind === "interest") &&
        Math.abs(diffDays(f.dateKey, p.dateKey)) <= MATCH_DAYS,
    );
    if (hit >= 0) {
      used.add(hit);
      const p = payouts[hit]!;
      return { dateKey: p.dateKey, kind: f.kind, gross: p.gross, net: p.gross - p.tds, received: true };
    }
    const tds = f.kind === "interest" ? Math.round(f.amount * tdsRate) : 0;
    return { dateKey: f.dateKey, kind: f.kind, gross: f.amount, net: f.amount - tds, received: false };
  });
}

/** How far through its term an investment is, and what is left: "1Y 2M left". */
function termProgress(from: string, to: string, today: string) {
  const total = Math.max(1, diffDays(from, to));
  const share = Math.min(1, Math.max(0, diffDays(from, today) / total));
  if (today >= to) return { share, left: "Due now" };
  let months = 0;
  while (addMonths(today, months + 1) <= to) months += 1;
  const days = diffDays(addMonths(today, months), to);
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = y || m ? [y ? `${y}Y` : "", m ? `${m}M` : ""] : [`${days}D`];
  return { share, left: `${parts.filter(Boolean).join(" ")} left` };
}

/** "12 Mar", with the year when it isn't this year. */
function payoutDate(key: string, today: string): string {
  const { year, month, day } = parseKey(key);
  const label = `${day} ${monthShort(month)}`;
  return year === parseKey(today).year ? label : `${label} ${year}`;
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
