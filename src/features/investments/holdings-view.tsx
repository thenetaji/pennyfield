import * as React from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { addMonths, monthShort, parseKey, type DateKey } from "@pennyfield/dates";
import { AppIcon } from "@pennyfield/icons";
import { haptic, useTokens, type CategoryColorKey } from "@pennyfield/theme";
import {
  Button,
  Card,
  Chip,
  OptionPicker,
  Pressable,
  ProgressBar,
  SegmentedControl,
  Text,
} from "@pennyfield/ui";

import type { InvestmentSummary } from "@/data/hooks";
import type { InvestmentType } from "@/db/schema";
import { TYPE_LABELS } from "@/lib/investments/tax";

import { dateLabel, rateLabel, SCHEDULE_LABELS } from "./format";
import {
  filterHoldings,
  groupHoldings,
  HOLDING_SORT_LABELS,
  platformBreakdown,
  platformOf,
  termProgress,
  typeBreakdown,
  type HoldingGroupData,
  type HoldingSort,
  type NextPayment,
  type Slice,
} from "./holdings";
import { useHoldingsView } from "./holdings-store";

type Fmt = (minor: number) => string;

const SLICE_COLORS: readonly CategoryColorKey[] = [
  "blue",
  "teal",
  "amber",
  "purple",
  "pink",
  "green",
  "orange",
  "cyan",
  "gray",
];

const SOON_MONTHS = 6;

export const TYPE_SHORT: Record<InvestmentType, string> = {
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

const monthYear = (key: string) => {
  const { month, year } = parseKey(key);
  return `${monthShort(month)} ${year}`;
};

const shortDate = (key: string) => {
  const { day, month } = parseKey(key);
  return `${day} ${monthShort(month)}`;
};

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

/** Inline search over holdings, opened from the header's search button. */
export function HoldingsSearchField() {
  const { colors } = useTokens();
  const query = useHoldingsView((s) => s.query);
  const setQuery = useHoldingsView((s) => s.setQuery);
  const setSearching = useHoldingsView((s) => s.setSearching);
  return (
    <View className="flex-row items-center gap-2 px-4 pb-1 pt-3">
      <View className="h-10 flex-1 flex-row items-center gap-2 rounded-[12px] bg-fill px-3">
        <AppIcon name="magnifyingglass" size={16} color={colors.textTertiary} />
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="Name, issuer, platform or ISIN"
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          maxFontSizeMultiplier={2}
          accessibilityLabel="Search holdings"
          style={Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : undefined}
          className="h-10 flex-1 text-[17px] text-foreground"
        />
      </View>
      <Button variant="barSecondary" size="sm" onPress={() => setSearching(false)}>
        Cancel
      </Button>
    </View>
  );
}

/** One stacked bar of the slices, a 2 pt gap between them. */
function StackedBar({ parts }: { parts: { key: string; share: number; color: string }[] }) {
  return (
    <View
      className="h-2.5 flex-row overflow-hidden rounded-full"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {parts.map((p, i) => (
        <View
          key={p.key}
          style={{
            flexGrow: Math.max(p.share, 0.004),
            flexBasis: 0,
            backgroundColor: p.color,
            marginLeft: i === 0 ? 0 : 2,
          }}
        />
      ))}
    </View>
  );
}

/** Open money by platform (Wint Wealth, Stable Money, a bank) or by kind; a row narrows the holdings below. */
export function AllocationCard({ open, fmt }: { open: readonly InvestmentSummary[]; fmt: Fmt }) {
  const { category, colors } = useTokens();
  const platforms = React.useMemo(() => platformBreakdown(open), [open]);
  const types = React.useMemo(() => typeBreakdown(open), [open]);
  const [mode, setMode] = React.useState(platforms.length > 1 || types.length < 2 ? 0 : 1);
  const platform = useHoldingsView((s) => s.platform);
  const setPlatform = useHoldingsView((s) => s.setPlatform);
  const selectedTypes = useHoldingsView((s) => s.types);
  const toggleType = useHoldingsView((s) => s.toggleType);
  const rows: (Slice<string> & { label: string; selected: boolean; onPress: () => void })[] =
    mode === 0
      ? platforms.map((p) => ({
          ...p,
          label: p.key,
          selected: platform === p.key,
          onPress: () => setPlatform(platform === p.key ? null : p.key),
        }))
      : types.map((t) => ({
          ...t,
          label: TYPE_LABELS[t.key],
          selected: selectedTypes.includes(t.key),
          onPress: () => toggleType(t.key),
        }));
  const colorAt = (i: number) => category[SLICE_COLORS[i % SLICE_COLORS.length]!];
  return (
    <Card className="mx-4 gap-3 rounded-[20px] px-4 pb-2 pt-3.5">
      <SegmentedControl
        values={["Platform", "Type"]}
        selectedIndex={mode}
        onChange={setMode}
        accessibilityLabel="Split holdings by"
      />
      <StackedBar parts={rows.map((r, i) => ({ key: r.key, share: r.share, color: colorAt(i) }))} />
      <View>
        {rows.map((r, i) => (
          <Pressable
            key={r.key}
            role="button"
            accessibilityState={{ selected: r.selected }}
            accessibilityLabel={`${r.label}, ${fmt(r.amount)}, ${Math.round(r.share * 100)} percent, ${r.count} ${r.count === 1 ? "holding" : "holdings"}`}
            accessibilityHint="Shows only these holdings"
            scale={0.98}
            onPress={() => {
              haptic("selection");
              r.onPress();
            }}
            className="min-h-[52px] flex-row items-center gap-3 py-2.5"
          >
            {i === 0 ? null : <Hairline inset={22} />}
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colorAt(i) }} />
            <View className="min-w-0 flex-1">
              <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
                {r.label}
              </Text>
              <Text variant="footnote" tone="secondary" numeric numberOfLines={1} className="mt-[2px]">
                {[`${r.count} ${r.count === 1 ? "holding" : "holdings"}`, r.rate === null ? undefined : `avg ${rateLabel(r.rate)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <View className="items-end">
              <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
                {fmt(r.amount)}
              </Text>
              <Text variant="footnote" tone="secondary" numeric className="mt-[2px]">
                {`${Math.round(r.share * 100)}%`}
              </Text>
            </View>
            {r.selected ? (
              <AppIcon name="checkmark" size={14} color={colors.accent} />
            ) : (
              <View style={{ width: 14 }} />
            )}
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

/** Chips over the holdings list: split by platform, sort, kinds, maturing soon, and any platform picked above. */
export function HoldingControls({
  open,
  platformCount,
}: {
  open: readonly InvestmentSummary[];
  platformCount: number;
}) {
  const sort = useHoldingsView((s) => s.sort);
  const setSort = useHoldingsView((s) => s.setSort);
  const byPlatform = useHoldingsView((s) => s.byPlatform);
  const toggleByPlatform = useHoldingsView((s) => s.toggleByPlatform);
  const types = useHoldingsView((s) => s.types);
  const toggleType = useHoldingsView((s) => s.toggleType);
  const platform = useHoldingsView((s) => s.platform);
  const setPlatform = useHoldingsView((s) => s.setPlatform);
  const maturingSoon = useHoldingsView((s) => s.maturingSoon);
  const toggleMaturingSoon = useHoldingsView((s) => s.toggleMaturingSoon);
  const clear = useHoldingsView((s) => s.clear);
  const [picking, setPicking] = React.useState(false);
  const present = React.useMemo(
    () => [...new Set(open.map((s) => s.investment.type))],
    [open],
  );
  const any = types.length > 0 || platform !== null || maturingSoon;
  const options = (Object.keys(HOLDING_SORT_LABELS) as HoldingSort[]).map((value) => ({
    value,
    label: HOLDING_SORT_LABELS[value],
  }));
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="items-center gap-2 px-4 pb-3"
        keyboardShouldPersistTaps="handled"
      >
        {platformCount > 1 ? (
          <Chip label="By platform" selected={byPlatform} onPress={toggleByPlatform} />
        ) : null}
        <Chip
          label={HOLDING_SORT_LABELS[sort]}
          trailingIcon="chevron.down"
          accessibilityLabel={`Sort by ${HOLDING_SORT_LABELS[sort].toLowerCase()}`}
          onPress={() => setPicking(true)}
        />
        {present.length > 1
          ? present.map((type) => (
              <Chip
                key={type}
                label={TYPE_SHORT[type]}
                selected={types.includes(type)}
                onPress={() => toggleType(type)}
              />
            ))
          : null}
        <Chip
          label={`Within ${SOON_MONTHS} months`}
          selected={maturingSoon}
          onPress={toggleMaturingSoon}
        />
        {platform ? (
          <Chip label={platform} selected onPress={() => setPlatform(null)} />
        ) : null}
        {any ? (
          <Pressable
            role="button"
            scale={1}
            dimTo={0.6}
            onPress={clear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="h-8 justify-center px-2"
          >
            <Text variant="callout" tone="accent">
              Clear
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <OptionPicker
        visible={picking}
        title="Sort holdings"
        options={options}
        selected={sort}
        onSelect={setSort}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

/** The holdings filtered by the search and chips, in the order and split the view asks for. */
export function useShownHoldings(open: readonly InvestmentSummary[], today: DateKey) {
  const query = useHoldingsView((s) => s.query);
  const searching = useHoldingsView((s) => s.searching);
  const types = useHoldingsView((s) => s.types);
  const platform = useHoldingsView((s) => s.platform);
  const maturingSoon = useHoldingsView((s) => s.maturingSoon);
  const sort = useHoldingsView((s) => s.sort);
  const byPlatform = useHoldingsView((s) => s.byPlatform);
  return React.useMemo(() => {
    const shown = filterHoldings(open, {
      query: searching ? query : "",
      types,
      platform,
      maturesBy: maturingSoon ? addMonths(today, SOON_MONTHS) : null,
    });
    const platformCount = new Set(open.map(platformOf)).size;
    const sections =
      byPlatform && platformCount > 1 && platform === null
        ? platformBreakdown(shown).map((p) => ({
            key: p.key,
            title: p.key as string | null,
            slice: p as Slice<string> | null,
            groups: groupHoldings(
              shown.filter((s) => platformOf(s) === p.key),
              sort,
            ),
          }))
        : [{ key: "all", title: null, slice: null, groups: groupHoldings(shown, sort) }];
    const filtered = shown.length !== open.length;
    return { shown, sections, platformCount, filtered };
  }, [open, query, searching, types, platform, maturingSoon, sort, byPlatform, today]);
}

function PlatformHeader({ slice, fmt }: { slice: Slice<string>; fmt: Fmt }) {
  return (
    <View className="flex-row items-baseline justify-between gap-3 px-5 pb-2 pt-4">
      <View className="min-w-0 flex-1 flex-row items-baseline gap-2">
        <Text variant="headline" numberOfLines={1} accessibilityRole="header" className="shrink">
          {slice.key}
        </Text>
        <Text variant="footnote" tone="secondary" numeric numberOfLines={1}>
          {[`${slice.count}`, slice.rate === null ? undefined : `avg ${rateLabel(slice.rate)}`]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <Text variant="headline" numeric>
        {fmt(slice.amount)}
      </Text>
    </View>
  );
}

export function HoldingsList({
  sections,
  fmt,
  today,
  next,
  toCome,
  onOpen,
}: {
  sections: ReturnType<typeof useShownHoldings>["sections"];
  fmt: Fmt;
  today: DateKey;
  next: Map<string, NextPayment>;
  toCome: (id: string) => number;
  onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = React.useState<string | null>(null);
  return (
    <>
      {sections.map((section) => (
        <View key={section.key}>
          {section.slice ? <PlatformHeader slice={section.slice} fmt={fmt} /> : null}
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {section.groups.map((g, i) =>
              g.lots.length === 1 ? (
                <HoldingRow
                  key={g.key}
                  summary={g.lots[0]!}
                  first={i === 0}
                  fmt={fmt}
                  today={today}
                  next={next.get(g.lots[0]!.investment.id)}
                  toCome={toCome(g.lots[0]!.investment.id)}
                  showPlatform={section.title === null}
                  onPress={() => onOpen(g.lots[0]!.investment.id)}
                />
              ) : (
                <HoldingGroup
                  key={g.key}
                  group={g}
                  first={i === 0}
                  expanded={expanded === `${section.key}:${g.key}`}
                  onToggle={() =>
                    setExpanded((k) => (k === `${section.key}:${g.key}` ? null : `${section.key}:${g.key}`))
                  }
                  fmt={fmt}
                  today={today}
                  next={next}
                  toCome={toCome}
                  showPlatform={section.title === null}
                  onOpen={onOpen}
                />
              ),
            )}
          </Card>
        </View>
      ))}
    </>
  );
}

function nextLine(next: NextPayment | undefined, fmt: Fmt): string | undefined {
  if (!next) return undefined;
  return `${next.principal ? "Back" : "Next"} ${fmt(next.amount)} on ${shortDate(next.dateKey)}`;
}

function earliest(list: (NextPayment | undefined)[]): NextPayment | undefined {
  let out: NextPayment | undefined;
  for (const n of list) {
    if (!n) continue;
    if (!out || n.dateKey < out.dateKey) out = n;
    else if (n.dateKey === out.dateKey)
      out = { ...out, amount: out.amount + n.amount, principal: out.principal || n.principal };
  }
  return out;
}

/** Amount and interest still to come, right-aligned. */
function AmountColumn({ amount, toCome, fmt }: { amount: number; toCome: number; fmt: Fmt }) {
  return (
    <View className="items-end">
      <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
        {fmt(amount)}
      </Text>
      {toCome > 0 ? (
        <Text
          variant="footnote"
          tone="income"
          numeric
          numberOfLines={1}
          className="mt-[3px]"
          accessibilityLabel={`${fmt(toCome)} interest to come`}
        >
          {`+${fmt(toCome)}`}
        </Text>
      ) : null}
    </View>
  );
}

function DetailLines({
  sub,
  progress,
  foot,
}: {
  sub: string;
  progress: number | null;
  foot: string;
}) {
  return (
    <>
      <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
        {sub}
      </Text>
      {progress !== null ? (
        <View className="mt-2 pr-1">
          <ProgressBar
            value={progress}
            height={3}
            fixedColor
            accessibilityLabel={`${Math.round(progress * 100)} percent of the term gone`}
          />
        </View>
      ) : null}
      {foot ? (
        <Text variant="caption" tone="tertiary" numeric numberOfLines={1} className="mt-1.5">
          {foot}
        </Text>
      ) : null}
    </>
  );
}

function HoldingRow({
  summary,
  first,
  fmt,
  today,
  next,
  toCome,
  showPlatform,
  onPress,
}: {
  summary: InvestmentSummary;
  first: boolean;
  fmt: Fmt;
  today: DateKey;
  next: NextPayment | undefined;
  toCome: number;
  showPlatform: boolean;
  onPress: () => void;
}) {
  const inv = summary.investment;
  const sub = [
    TYPE_SHORT[inv.type],
    rateLabel(inv.rate),
    showPlatform ? inv.platform.trim() || undefined : undefined,
    SCHEDULE_LABELS[inv.payout],
  ]
    .filter(Boolean)
    .join(" · ");
  const foot = [
    nextLine(next, fmt),
    inv.maturityDate ? `Matures ${monthYear(inv.maturityDate)}` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      role="button"
      accessibilityLabel={inv.name}
      scale={0.98}
      onPress={onPress}
      className="min-h-[62px] flex-row items-start gap-3 px-4 py-3"
    >
      {first ? null : <Hairline inset={64} />}
      <View className="pt-0.5">
        <TypeTile type={inv.type} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
          {inv.name}
        </Text>
        <DetailLines sub={sub} progress={termProgress(inv, today)} foot={foot} />
      </View>
      <AmountColumn amount={inv.amount} toCome={toCome} fmt={fmt} />
    </Pressable>
  );
}

function HoldingGroup({
  group,
  first,
  expanded,
  onToggle,
  fmt,
  today,
  next,
  toCome,
  showPlatform,
  onOpen,
}: {
  group: HoldingGroupData;
  first: boolean;
  expanded: boolean;
  onToggle: () => void;
  fmt: Fmt;
  today: DateKey;
  next: Map<string, NextPayment>;
  toCome: (id: string) => number;
  showPlatform: boolean;
  onOpen: (id: string) => void;
}) {
  const { colors } = useTokens();
  const { lots } = group;
  const head = lots[0]!.investment;
  const ends = lots.map((s) => s.investment.maturityDate).filter((d): d is string => !!d);
  const maturity =
    ends.length === 0
      ? undefined
      : monthYear(ends[0]!) === monthYear(ends[ends.length - 1]!)
        ? `Matures ${monthYear(ends[0]!)}`
        : `Matures ${monthYear(ends[0]!)} – ${monthYear(ends[ends.length - 1]!)}`;
  const platforms = [...new Set(lots.map((s) => s.investment.platform.trim()).filter(Boolean))];
  const sub = [
    `${lots.length} holdings`,
    rateLabel(group.rate),
    showPlatform && platforms.length > 0 ? platforms.join(", ") : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const foot = [nextLine(earliest(lots.map((s) => next.get(s.investment.id))), fmt), maturity]
    .filter(Boolean)
    .join(" · ");
  const pending = lots.reduce((n, s) => n + toCome(s.investment.id), 0);
  return (
    <View>
      <Pressable
        role="button"
        accessibilityLabel={group.name}
        accessibilityState={{ expanded }}
        scale={0.98}
        onPress={onToggle}
        className="min-h-[62px] flex-row items-start gap-3 px-4 py-3"
      >
        {first ? null : <Hairline inset={64} />}
        <View className="pt-0.5">
          <TypeTile type={head.type} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
            {group.name}
          </Text>
          <DetailLines sub={sub} progress={null} foot={foot} />
        </View>
        <AmountColumn amount={group.amount} toCome={pending} fmt={fmt} />
        <View className="pt-1.5">
          <AppIcon name={expanded ? "chevron.up" : "chevron.down"} size={12} color={colors.textTertiary} />
        </View>
      </Pressable>
      {expanded
        ? lots.map((s) => {
            const inv = s.investment;
            const progress = termProgress(inv, today);
            return (
              <Pressable key={inv.id} role="button" onPress={() => onOpen(inv.id)}>
                <View className="flex-row items-center gap-3 py-2.5 pl-[64px] pr-4">
                  <View className="min-w-0 flex-1">
                    <Text variant="subhead" numberOfLines={1}>
                      {inv.maturityDate ? `Matures ${dateLabel(inv.maturityDate)}` : "No maturity date"}
                    </Text>
                    <Text variant="footnote" tone="secondary" numberOfLines={1}>
                      {[
                        `Bought ${dateLabel(inv.buyDate)}`,
                        rateLabel(inv.rate),
                        nextLine(next.get(inv.id), fmt),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {progress !== null ? (
                      <View className="mt-1.5 pr-1">
                        <ProgressBar value={progress} height={3} fixedColor />
                      </View>
                    ) : null}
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
