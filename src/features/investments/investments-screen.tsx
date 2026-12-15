import { useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { addMonths, makeKey, monthShort, parseKey, type DateKey } from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { Amount, Button, Card, Pressable, SectionHeader, Text } from "@pennyfield/ui";
import { AppIcon } from "@pennyfield/icons";
import { useTokens } from "@pennyfield/theme";

import {
  useInvestmentInsights,
  useInvestments,
  useTodayKey,
  type InvestmentSummary,
} from "@/data/hooks";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import type { UpcomingPayout } from "@/lib/investments/returns";
import { investmentTips, type Tip } from "@/lib/investments/tips";
import type { InvestmentType } from "@/db/schema";

import { dateLabel, rateLabel } from "./format";
import { MonthBars } from "./insight-cards";
import { useBondImport } from "./use-bond-import";

const COMING_UP = 3;

const monthYear = (key: string) => {
  const { month, year } = parseKey(key);
  return `${monthShort(month)} ${year}`;
};

const dayMonth = (key: string) => {
  const { month, day } = parseKey(key);
  return `${day} ${monthShort(month)}`;
};

/** The Investments page of the Activity tab: what is invested, what it pays and when. Breakdowns and tools live on Details. */
export function InvestmentsPage() {
  const router = useRouter();
  const money = useMoneyContext();
  const today = useTodayKey();
  const list = useInvestments();
  const insights = useInvestmentInsights();
  const { colors } = useTokens();
  const [allUpcoming, setAllUpcoming] = React.useState(false);
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const currency = list[0]?.investment.currency ?? "INR";
  const runImport = useBondImport(currency);

  if (list.length === 0) {
    return (
      <View className="items-center px-6 pt-24">
        <View
          className="mb-5 h-16 w-16 items-center justify-center rounded-[20px]"
          style={{ backgroundColor: colors.fill }}
        >
          <AppIcon name="chart.line.uptrend.xyaxis" size={30} color={colors.text} />
        </View>
        <Text variant="title2" className="text-center">
          No investments yet
        </Text>
        <Text variant="subhead" tone="secondary" className="mt-1 text-center">
          FDs and bonds, with every payout and tax.
        </Text>
        <View className="mt-8 gap-3 self-stretch">
          <Button size="lg" onPress={() => router.push("/investments/new")}>
            Add investment
          </Button>
          <Button size="lg" variant="secondary" onPress={() => void runImport()}>
            Import bond reports
          </Button>
        </View>
      </View>
    );
  }

  const open = list.filter((s) => s.status !== "closed");
  const decimals = money.showDecimals ? undefined : 0;
  const fmt = (minor: number) =>
    formatMoney(minor, currency, { locale: money.locale, sign: "none", decimals });
  const openInvestment = (id: string) =>
    router.push({ pathname: "/investments/[id]", params: { id } });

  const received = open.reduce((sum, s) => {
    const r = insights.returns[s.investment.id];
    return sum + (r ? r.expectedInterest - r.interestToCome : 0);
  }, 0);
  const earned = received + insights.accrued;
  const rated = open.filter((s) => s.investment.rate !== null);
  const ratedAmount = rated.reduce((sum, s) => sum + s.investment.amount, 0);
  const avgRate =
    ratedAmount > 0
      ? rated.reduce((sum, s) => sum + s.investment.amount * (s.investment.rate ?? 0), 0) / ratedAmount
      : null;
  const facts = [
    avgRate !== null ? `${Number(avgRate.toFixed(2))}% average` : null,
    insights.lastBackOn ? `all back by ${monthYear(insights.lastBackOn)}` : null,
  ].filter(Boolean);

  const income = interestByMonth(insights.upcoming, today);
  const incomeTotal = income.reduce((sum, m) => sum + m.amount, 0);
  const next = insights.upcoming.find((p) => p.kind === "interest");
  const upcoming = mergeSameDay(insights.upcoming);
  const shownUpcoming = allUpcoming ? upcoming : upcoming.slice(0, COMING_UP);

  const tip = investmentTips({
    investments: open.map((s) => s.investment),
    today,
    taxRate: insights.taxRate,
    fmt,
    dateLabel,
  })[0];
  const openTip = (t: Tip) => {
    if (t.investmentId) openInvestment(t.investmentId);
    else router.push("/investments/details");
  };

  return (
    <ScrollView
      className="flex-1"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="pb-24"
    >
      <View className="px-5 pt-4">
        <Text variant="subhead" tone="secondary">
          Invested
        </Text>
        <Amount value={fmt(insights.invested)} variant="hero" className="mt-1" />
        <Text variant="subhead" tone="secondary" numeric className="mt-2">
          {earned > 0 ? <Text variant="subhead" tone="income" numeric>{`+${fmt(earned)} earned`}</Text> : null}
          {earned > 0 && facts.length > 0 ? " · " : ""}
          {facts.join(" · ")}
        </Text>
      </View>

      {incomeTotal > 0 ? (
        <>
          <SectionHeader title="Income" />
          <Card className="mx-4 rounded-[20px] px-4 pb-3 pt-3.5">
            <View className="flex-row items-baseline justify-between pb-2">
              <Text variant="footnote" tone="secondary">
                {next ? `Next ${fmt(next.amount)} on ${dayMonth(next.dateKey)}` : "Interest by month"}
              </Text>
              <Text variant="footnote" tone="secondary" numeric>
                {`${fmt(incomeTotal)} in 12 months`}
              </Text>
            </View>
            <MonthBars
              data={income}
              currency={currency}
              locale={money.locale}
              fmt={fmt}
              label="Interest per month for the next 12 months"
            />
          </Card>
        </>
      ) : null}

      {open.length > 0 ? (
        <>
          <SectionHeader title="Holdings" />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {groupHoldings(open).map((g, i) =>
              g.lots.length === 1 ? (
                <HoldingRow
                  key={g.key}
                  summary={g.lots[0]!}
                  first={i === 0}
                  toCome={insights.returns[g.lots[0]!.investment.id]?.interestToCome ?? 0}
                  fmt={fmt}
                  onPress={() => openInvestment(g.lots[0]!.investment.id)}
                />
              ) : (
                <HoldingGroup
                  key={g.key}
                  name={g.name}
                  lots={g.lots}
                  first={i === 0}
                  expanded={expanded === g.key}
                  onToggle={() => setExpanded((k) => (k === g.key ? null : g.key))}
                  toCome={(id) => insights.returns[id]?.interestToCome ?? 0}
                  fmt={fmt}
                  onOpen={openInvestment}
                />
              ),
            )}
          </Card>
        </>
      ) : null}

      {upcoming.length > 0 ? (
        <>
          <SectionHeader
            title="Coming up"
            actionLabel={upcoming.length > COMING_UP ? (allUpcoming ? "Less" : "See all") : undefined}
            onAction={() => setAllUpcoming((v) => !v)}
          />
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {shownUpcoming.map((p, i) => (
              <Pressable
                key={`${p.investmentId}${p.dateKey}${p.kind}`}
                role="button"
                scale={0.98}
                onPress={() => openInvestment(p.investmentId)}
                className="min-h-[58px] flex-row items-center gap-3 px-4 py-3"
              >
                {i > 0 ? <Hairline inset={16} /> : null}
                <Text variant="footnote" tone="secondary" numeric className="w-14">
                  {dayMonth(p.dateKey)}
                </Text>
                <View className="min-w-0 flex-1">
                  <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
                    {p.name}
                  </Text>
                  <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
                    {[p.kind === "interest" ? "Interest" : "Your money back", p.count > 1 ? `${p.count} buys` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
                  {`+${fmt(p.amount)}`}
                </Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      {tip ? (
        <Card className="mx-4 mt-8 overflow-hidden rounded-[20px] p-0">
          <TipRow tip={tip} onPress={() => openTip(tip)} />
        </Card>
      ) : null}

      <Card className="mx-4 mt-8 overflow-hidden rounded-[20px] p-0">
        <Pressable
          role="button"
          scale={0.98}
          onPress={() => router.push("/investments/details")}
          className="min-h-[58px] flex-row items-center gap-3 px-4 py-3"
        >
          <View className="min-w-0 flex-1">
            <Text variant="callout" className="font-medium tracking-[-0.2px]">
              Details
            </Text>
            <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
              Split, tax by year, closed and import
            </Text>
          </View>
          <AppIcon name="chevron.right" size={13} color={colors.textTertiary} />
        </Pressable>
      </Card>
    </ScrollView>
  );
}

/** Interest due in each of the next 12 calendar months, this month first. */
function interestByMonth(upcoming: readonly UpcomingPayout[], today: DateKey) {
  const { year, month } = parseKey(today);
  const first = makeKey(year, month, 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ key: addMonths(first, i), amount: 0 }));
  for (const p of upcoming) {
    if (p.kind !== "interest") continue;
    const slot = months.find((m) => m.key.slice(0, 7) === p.dateKey.slice(0, 7));
    if (slot) slot.amount += p.amount;
  }
  return months;
}

/** Several buys of one bond paying on the same day read as one payout. */
function mergeSameDay(upcoming: readonly UpcomingPayout[]) {
  const out: (UpcomingPayout & { count: number })[] = [];
  for (const p of upcoming) {
    const same = out.find((q) => q.name === p.name && q.dateKey === p.dateKey && q.kind === p.kind);
    if (same) {
      same.amount += p.amount;
      same.count += 1;
    } else out.push({ ...p, count: 1 });
  }
  return out;
}

export function Hairline({ inset }: { inset: number }) {
  const { colors } = useTokens();
  return (
    <View
      className="absolute right-0 top-0"
      style={{ left: inset, height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }}
    />
  );
}

export function TypeTile({ type }: { type: InvestmentType }) {
  const { colors } = useTokens();
  return (
    <View
      className="h-9 w-9 items-center justify-center rounded-[11px]"
      style={{ backgroundColor: colors.fill }}
    >
      <AppIcon name={TYPE_ICONS[type]} size={18} color={colors.text} />
    </View>
  );
}

function HoldingRow({
  summary,
  first,
  toCome,
  fmt,
  onPress,
}: {
  summary: InvestmentSummary;
  first: boolean;
  toCome: number;
  fmt: (minor: number) => string;
  onPress: () => void;
}) {
  const inv = summary.investment;
  const sub = [
    TYPE_SHORT[inv.type],
    rateLabel(inv.rate),
    inv.maturityDate ? `back ${monthYear(inv.maturityDate)}` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      role="button"
      accessibilityLabel={inv.name}
      scale={0.98}
      onPress={onPress}
      className="min-h-[62px] flex-row items-center gap-3 px-4 py-3"
    >
      {first ? null : <Hairline inset={64} />}
      <TypeTile type={inv.type} />
      <View className="min-w-0 flex-1">
        <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
          {inv.name}
        </Text>
        <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
          {sub}
        </Text>
      </View>
      <View className="items-end">
        <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
          {fmt(inv.amount)}
        </Text>
        {toCome > 0 ? (
          <Text variant="caption" tone="tertiary" numeric className="mt-[3px]">
            {`+${fmt(toCome)} to come`}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const TYPE_SHORT: Record<InvestmentType, string> = {
  fd: "FD",
  bond: "Bond",
  gsec: "G-Sec",
  tbill: "T-Bill",
  other: "Other",
};

const TYPE_ICONS: Record<InvestmentType, string> = {
  fd: "building.columns.fill",
  bond: "doc.text.fill",
  gsec: "shield.fill",
  tbill: "doc.text.fill",
  other: "chart.line.uptrend.xyaxis",
};

const TIP_ICONS = { warning: "shield.fill", info: "lightbulb.fill", good: "checkmark.circle.fill" } as const;

export function TipRow({ tip, onPress, first = true }: { tip: Tip; onPress?: () => void; first?: boolean }) {
  const { colors } = useTokens();
  const body = (
    <View className="flex-row gap-3 px-4 py-3.5">
      {first ? null : <Hairline inset={64} />}
      <View
        className="h-9 w-9 items-center justify-center rounded-[11px]"
        style={{ backgroundColor: colors.fill }}
      >
        <AppIcon name={TIP_ICONS[tip.tone]} size={18} color={colors.text} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="callout" className="font-medium tracking-[-0.2px]">
          {tip.title}
        </Text>
        <Text variant="footnote" tone="secondary" className="mt-[3px]">
          {tip.body}
        </Text>
      </View>
    </View>
  );
  return onPress ? (
    <Pressable role="button" scale={0.99} onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** Buys of the same issuer, e.g. several UGRO series, shown as one holding. */
function groupHoldings(list: readonly InvestmentSummary[]) {
  const groups = new Map<string, { key: string; name: string; lots: InvestmentSummary[] }>();
  for (const s of list) {
    const inv = s.investment;
    const name = (inv.issuer || inv.name).trim();
    const key = `${inv.type}:${name.toLowerCase()}`;
    const g = groups.get(key) ?? { key, name: inv.name, lots: [] };
    g.lots.push(s);
    groups.set(key, g);
  }
  for (const g of groups.values())
    g.lots.sort((a, b) =>
      (a.investment.maturityDate ?? "9").localeCompare(b.investment.maturityDate ?? "9"),
    );
  return [...groups.values()];
}

function HoldingGroup({
  name,
  lots,
  first,
  expanded,
  onToggle,
  toCome,
  fmt,
  onOpen,
}: {
  name: string;
  lots: InvestmentSummary[];
  first: boolean;
  expanded: boolean;
  onToggle: () => void;
  toCome: (id: string) => number;
  fmt: (minor: number) => string;
  onOpen: (id: string) => void;
}) {
  const { colors } = useTokens();
  const head = lots[0]!.investment;
  const total = lots.reduce((n, s) => n + s.investment.amount, 0);
  const interest = lots.reduce((n, s) => n + toCome(s.investment.id), 0);
  const rated = lots.filter((s) => s.investment.rate !== null);
  const rate = rated.length
    ? rated.reduce((n, s) => n + s.investment.amount * (s.investment.rate ?? 0), 0) /
      Math.max(1, rated.reduce((n, s) => n + s.investment.amount, 0))
    : null;
  const ends = lots.map((s) => s.investment.maturityDate).filter((d): d is string => !!d);
  const back =
    ends.length === 0
      ? undefined
      : monthYear(ends[0]!) === monthYear(ends[ends.length - 1]!)
        ? `back ${monthYear(ends[0]!)}`
        : `back ${monthYear(ends[0]!)} – ${monthYear(ends[ends.length - 1]!)}`;
  const sub = [`${lots.length} buys`, rateLabel(rate), back].filter(Boolean).join(" · ");
  return (
    <View>
      <Pressable
        role="button"
        accessibilityLabel={name}
        accessibilityState={{ expanded }}
        scale={0.98}
        onPress={onToggle}
        className="min-h-[62px] flex-row items-center gap-3 px-4 py-3"
      >
        {first ? null : <Hairline inset={64} />}
        <TypeTile type={head.type} />
        <View className="min-w-0 flex-1">
          <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
            {name}
          </Text>
          <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
            {sub}
          </Text>
        </View>
        <View className="items-end">
          <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
            {fmt(total)}
          </Text>
          {interest > 0 ? (
            <Text variant="caption" tone="tertiary" numeric className="mt-[3px]">
              {`+${fmt(interest)} to come`}
            </Text>
          ) : null}
        </View>
        <AppIcon name={expanded ? "chevron.up" : "chevron.down"} size={12} color={colors.textTertiary} />
      </Pressable>
      {expanded
        ? lots.map((s) => {
            const inv = s.investment;
            return (
              <Pressable key={inv.id} role="button" onPress={() => onOpen(inv.id)}>
                <View className="flex-row items-center gap-3 py-2.5 pl-[64px] pr-4">
                  <View className="min-w-0 flex-1">
                    <Text variant="subhead" numberOfLines={1}>
                      {inv.maturityDate ? `Back ${dateLabel(inv.maturityDate)}` : "Open-ended"}
                    </Text>
                    <Text variant="footnote" tone="secondary" numberOfLines={1}>
                      {[`Bought ${dateLabel(inv.buyDate)}`, rateLabel(inv.rate)].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <Text variant="subhead" numeric>
                    {fmt(inv.amount)}
                  </Text>
                  <AppIcon name="chevron.right" size={12} color={colors.textTertiary} />
                </View>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}
