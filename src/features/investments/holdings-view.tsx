import * as React from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { monthShort, parseKey } from "@pennyfield/dates";
import { AppIcon } from "@pennyfield/icons";
import { haptic, useTokens, type CategoryColorKey } from "@pennyfield/theme";
import {
  Button,
  Card,
  Chip,
  OptionPicker,
  Pressable,
  SegmentedControl,
  Text,
} from "@pennyfield/ui";

import type { InvestmentSummary } from "@/data/hooks";
import type { InvestmentType } from "@/db/schema";
import { TYPE_LABELS } from "@/lib/investments/tax";

import { dateLabel, rateLabel } from "./format";
import {
  filterHoldings,
  groupHoldings,
  HOLDING_SORT_LABELS,
  platformBreakdown,
  typeBreakdown,
  type HoldingGroupData,
  type HoldingSort,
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

/** Section titles when holdings are split by kind. */
const TYPE_PLURAL: Record<InvestmentType, string> = {
  fd: "Fixed deposits",
  bond: "Bonds",
  gsec: "Government bonds",
  tbill: "Treasury bills",
  other: "Other",
};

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
  const [mode, setMode] = React.useState(types.length > 1 || platforms.length < 2 ? 0 : 1);
  const platform = useHoldingsView((s) => s.platform);
  const setPlatform = useHoldingsView((s) => s.setPlatform);
  const selectedTypes = useHoldingsView((s) => s.types);
  const toggleType = useHoldingsView((s) => s.toggleType);
  const rows: (Slice<string> & { label: string; selected: boolean; onPress: () => void })[] =
    mode === 1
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
        values={["Type", "Platform"]}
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
                {[`${r.count} ${r.count === 1 ? "holding" : "holdings"}`, rateLabel(r.rate)]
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

/** Sort, plus a chip for each type or platform picked in Allocation; Clear when any is on. */
export function HoldingControls() {
  const sort = useHoldingsView((s) => s.sort);
  const setSort = useHoldingsView((s) => s.setSort);
  const types = useHoldingsView((s) => s.types);
  const toggleType = useHoldingsView((s) => s.toggleType);
  const platform = useHoldingsView((s) => s.platform);
  const setPlatform = useHoldingsView((s) => s.setPlatform);
  const clear = useHoldingsView((s) => s.clear);
  const [picking, setPicking] = React.useState(false);
  const any = types.length > 0 || platform !== null;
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
        <Chip
          label={HOLDING_SORT_LABELS[sort]}
          trailingIcon="chevron.down"
          accessibilityLabel={`Sort by ${HOLDING_SORT_LABELS[sort].toLowerCase()}`}
          onPress={() => setPicking(true)}
        />
        {types.map((type) => (
          <Chip key={type} label={TYPE_SHORT[type]} selected onPress={() => toggleType(type)} />
        ))}
        {platform ? <Chip label={platform} selected onPress={() => setPlatform(null)} /> : null}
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

/** The holdings filtered by the search and chips, one section per kind (bonds, FDs) when there is more than one. */
export function useShownHoldings(open: readonly InvestmentSummary[]) {
  const query = useHoldingsView((s) => s.query);
  const searching = useHoldingsView((s) => s.searching);
  const types = useHoldingsView((s) => s.types);
  const platform = useHoldingsView((s) => s.platform);
  const sort = useHoldingsView((s) => s.sort);
  return React.useMemo(() => {
    const shown = filterHoldings(open, {
      query: searching ? query : "",
      types,
      platform,
      maturesBy: null,
    });
    const kinds = typeBreakdown(shown);
    const sections =
      kinds.length > 1
        ? kinds.map((k) => ({
            key: k.key as string,
            title: TYPE_PLURAL[k.key] as string | null,
            amount: k.amount,
            groups: groupHoldings(
              shown.filter((s) => s.investment.type === k.key),
              sort,
            ),
          }))
        : [{ key: "all", title: null, amount: 0, groups: groupHoldings(shown, sort) }];
    return { shown, sections, filtered: shown.length !== open.length };
  }, [open, query, searching, types, platform, sort]);
}

export function HoldingsList({
  sections,
  fmt,
  onOpen,
}: {
  sections: ReturnType<typeof useShownHoldings>["sections"];
  fmt: Fmt;
  onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = React.useState<string | null>(null);
  return (
    <>
      {sections.map((section, n) => (
        <View key={section.key}>
          {section.title ? (
            <View className={`flex-row items-baseline justify-between px-5 pb-2 ${n === 0 ? "pt-1" : "pt-5"}`}>
              <Text variant="footnote" tone="secondary" accessibilityRole="header" className="font-semibold">
                {section.title}
              </Text>
              <Text variant="footnote" tone="secondary" numeric>
                {fmt(section.amount)}
              </Text>
            </View>
          ) : null}
          <Card className="mx-4 overflow-hidden rounded-[20px] p-0">
            {section.groups.map((g, i) =>
              g.lots.length === 1 ? (
                <HoldingRow
                  key={g.key}
                  summary={g.lots[0]!}
                  first={i === 0}
                  fmt={fmt}
                  onPress={() => onOpen(g.lots[0]!.investment.id)}
                />
              ) : (
                <HoldingGroup
                  key={g.key}
                  group={g}
                  first={i === 0}
                  expanded={expanded === g.key}
                  onToggle={() => setExpanded((k) => (k === g.key ? null : g.key))}
                  fmt={fmt}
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

function HoldingRow({
  summary,
  first,
  fmt,
  onPress,
}: {
  summary: InvestmentSummary;
  first: boolean;
  fmt: Fmt;
  onPress: () => void;
}) {
  const inv = summary.investment;
  const sub = [
    TYPE_SHORT[inv.type],
    rateLabel(inv.rate),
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
      <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
        {fmt(inv.amount)}
      </Text>
    </Pressable>
  );
}

function HoldingGroup({
  group,
  first,
  expanded,
  onToggle,
  fmt,
  onOpen,
}: {
  group: HoldingGroupData;
  first: boolean;
  expanded: boolean;
  onToggle: () => void;
  fmt: Fmt;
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
  const sub = [`${lots.length} holdings`, rateLabel(group.rate), maturity].filter(Boolean).join(" · ");
  return (
    <View>
      <Pressable
        role="button"
        accessibilityLabel={group.name}
        accessibilityState={{ expanded }}
        scale={0.98}
        onPress={onToggle}
        className="min-h-[62px] flex-row items-center gap-3 px-4 py-3"
      >
        {first ? null : <Hairline inset={64} />}
        <TypeTile type={head.type} />
        <View className="min-w-0 flex-1">
          <Text variant="callout" numberOfLines={1} className="font-medium tracking-[-0.2px]">
            {group.name}
          </Text>
          <Text variant="footnote" tone="secondary" numberOfLines={1} className="mt-[3px]">
            {sub}
          </Text>
        </View>
        <Text variant="callout" numeric className="font-semibold tracking-[-0.2px]">
          {fmt(group.amount)}
        </Text>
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
                      {inv.maturityDate ? `Matures ${dateLabel(inv.maturityDate)}` : "No maturity date"}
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
