import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import * as React from "react";
import {
  ScrollView,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

import { ReportEntryRow } from "@/features/report/entry";
import { ReviewEntryCards } from "@/features/review/entry";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  Amount,
  Card,
  Chip,
  Pressable,
  SectionHeader,
  Text,
} from "@pennyfield/ui";
import { Reveal, ScrollRevealProvider, useScrollReveal } from "@/components/app/scroll-reveal";
import { Donut } from "@pennyfield/charts/components";
import {
  useAnalyzer,
  useBreakdown,
  useBudgets,
  useInsightLines,
  useInsights,
  useSetting,
  useSettings,
  useTagGroups,
  useTags,
  useTodayKey,
  useFirstEntryDay,
  useTaxContext,
} from "@/data/hooks";
import {
  addDays,
  periodLabel,
  addMonths,
  periodFor,
  type DateKey,
  type Period,
  type PeriodSettings,
} from "@pennyfield/dates";
import { Stagger } from "@pennyfield/motion";
import { formatMoney, formatMoneyForSpeech } from "@pennyfield/money";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { haptic, useTokens } from "@pennyfield/theme";
import {
  BREAKDOWN_BYS,
  addSavedView,
  monthlyTotals,
  removeSavedView,
  tagGroupBy,
  tagGroupIdOf,
  viewIsAvailable,
  type BaseBreakdownBy,
  type BreakdownBy,
  type InsightsScope,
  type PathStep,
  type SavedView,
} from "@/lib/insights";
import { newId } from "@pennyfield/data";
import {
  allTimeStart,
  archiveCutoff,
} from "@/lib/archive";
import type { BreakdownSlice } from "@/data/hooks";

import { AnalyzerSection } from "./analyzer-section";
import { BothHero } from "./both-hero";
import { BreakdownList } from "./breakdown-list";
import {
  breakdownDonut,
  breakdownLabel,
  breakdownSummary,
  breakdownTitle,
  selectedSlices,
} from "./breakdown-model";
import { CashFlowCard } from "./cash-flow-card";
import {
  cashFlowMonths,
  cashFlowRange,
  monthlyCashFlow,
} from "./cashflow-model";
import { CategoryList, type CategoryListItem } from "./category-list";
import { CompareCard } from "./compare-card";
import { Crumbs, SplitChip, ViewsRow } from "./drill-bar";
import {
  backTo,
  drillInto,
  showsView,
  splitOptions,
  viewName,
  type DrillState,
} from "./drill-model";
import { FlowCard } from "./flow-card";
import { deltaLine, previousName, trendBadge } from "./labels";
import { KindMenu } from "./kind-menu";
import { donutData, keyForName, listItems, summaryLabel } from "./model";
import { NetWorthCard } from "./net-worth-card";
import {
  canStepForward,
  firstParam,
  parseBreakdownBy,
  parseInsightsParams,
  parseScope,
  periodOf,
  singleKind,
  stepView,
  type InsightsContext,
  type InsightsKind,
  type InsightsParams,
  type InsightsView,
} from "./params";
import { PayeesCard } from "./payees-card";
import { PeriodControls, type PeriodChoice } from "./period-controls";
import { AllTimeSummary, type YearRow } from "./years-card";
import { useRangeStore } from "./range-store";
import { ScopeBar } from "./scope-bar";
import { TopWash } from "@/components/app/surface";

import { InvestmentsChapter } from "./investments-chapter";
import { TrendSection } from "./trend-section";
import {
  categoryKeyOf,
  categoryTrends,
  comparePeriods,
  totalsByCategory,
  trendsRange,
} from "./trends-model";

const LIST_TITLES: Record<BaseBreakdownBy, string> = {
  category: "Categories",
  group: "Groups",
  side: "Business",
  tag: "Tags",
  account: "Accounts",
  merchant: "Merchants",
};

/** The screen reads top to bottom as one story; each chapter mounts as the scroll nears it. */
const CHAPTERS = ["trend", "flow", "payees", "worth"] as const;
type Chapter = (typeof CHAPTERS)[number];
/** How close to the bottom of what is mounted the next chapter starts. */
const REVEAL_DISTANCE = 900;

function chapterOfParam(section: string | undefined): Chapter | null {
  if (section === "compare") return "trend";
  return CHAPTERS.find((c) => c === section) ?? null;
}

/** Opens a group of cards: one level above the cards' own `SectionHeader` titles. */
function ChapterLabel({ title }: { title: string }) {
  return (
    <Text
      variant="title2"
      accessibilityRole="header"
      className="px-5 pt-12 text-[26px] font-bold leading-[31px] tracking-[-0.5px]"
    >
      {title}
    </Text>
  );
}

/** Category rows shown before "Show all". */
const LIST_LIMIT = 6;

type Selection = { key: string } | { name: string } | null;

export default function InsightsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams() as InsightsParams & {
    section?: string;
    worth?: string;
    /** Changes on every navigation that should re-apply the period params to an already-mounted tab. */
    nav?: string;
  };
  const settings = useSettings();
  const money = useMoneyContext();
  const today = useTodayKey();
  const openRange = useRangeStore((s) => s.open);

  const { startMonth: taxStart } = useTaxContext();
  const periodSettings = React.useMemo<PeriodSettings>(
    () => ({
      weekStart: settings.week_start,
      monthStart: settings.month_start,
      yearStart: taxStart,
    }),
    [settings.week_start, settings.month_start, taxStart],
  );
  const [initial] = React.useState(() =>
    parseInsightsParams(params, today, periodSettings),
  );
  const [view, setView] = React.useState<InsightsView>(initial.view);
  const [selection, setSelection] = React.useState<Selection>(
    initial.select ? { name: initial.select } : null,
  );
  const [by, setBy] = React.useState<BreakdownBy>(() =>
    parseBreakdownBy(params.by),
  );
  const [scope, setScope] = React.useState<InsightsScope>(() =>
    parseScope(params),
  );
  const [path, setPath] = React.useState<PathStep[]>([]);
  const [splitBy, setSplitBy] = React.useState<BreakdownBy | null>(null);
  const tagGroups = useTagGroups();
  const tags = useTags();
  const [savedViews, setSavedViews] = useSetting("insights_views");
  const [linkedChapter] = React.useState(() =>
    chapterOfParam(firstParam(params.section)),
  );
  const [chaptersShown, setChaptersShown] = React.useState(() =>
    linkedChapter ? CHAPTERS.indexOf(linkedChapter) + 1 : 1,
  );
  const showsChapter = (chapter: Chapter) =>
    CHAPTERS.indexOf(chapter) < chaptersShown;
  const scrollRef = React.useRef<ScrollView>(null);
  const reveal = useScrollReveal();
  const revealIfNear = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const left =
      contentSize.height - contentOffset.y - layoutMeasurement.height;
    if (left < REVEAL_DISTANCE)
      setChaptersShown((n) => Math.min(n + 1, CHAPTERS.length));
  };
  const scrollToLinked = (chapter: Chapter, e: LayoutChangeEvent) => {
    if (chapter === linkedChapter)
      scrollRef.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: false });
  };
  const [showAll, setShowAll] = React.useState(false);

  const navKey = [
    params.nav,
    params.period,
    params.offset,
    params.kind,
    params.from,
    params.to,
    params.select,
  ].join("|");
  const appliedNav = React.useRef(navKey);
  React.useEffect(() => {
    if (appliedNav.current === navKey) return;
    appliedNav.current = navKey;
    const next = parseInsightsParams(params, today, periodSettings);
    setView(next.view);
    setSelection(next.select ? { name: next.select } : null);
    setShowAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey]);

  // Back on Insights after a while: show this month again. A quick trip into a category keeps the place.
  const leftAt = React.useRef<number | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      if (leftAt.current !== null && Date.now() - leftAt.current > 60_000)
        setView((current) => ({ ...current, type: "month", anchor: today, custom: null, all: false }));
      return () => {
        leftAt.current = Date.now();
      };
    }, [today]),
  );

  const firstDay = useFirstEntryDay();
  const cutoff = archiveCutoff(settings.archived_through, today, taxStart);
  const allFrom = allTimeStart(firstDay, cutoff, today);
  const period = periodOf(
    view.all ? { ...view, type: "custom", custom: { from: allFrom, to: today } } : view,
    periodSettings,
  );
  const mode: PeriodChoice = view.all ? "all" : view.type;
  const both = view.kind === "both";
  const kind = singleKind(view.kind);
  const spending = useInsights(period, "expense", today, scope);
  const income = useInsights(period, "income", today, scope);
  const insights = kind === "income" ? income : spending;
  const breakdownOptions = React.useMemo(
    () => ({ path, splitBy }),
    [path, splitBy],
  );
  const breakdown = useBreakdown(period, kind, by, scope, breakdownOptions);
  // The plain category list reads the whole period; inside a drill-down or a split the breakdown carries it.
  const byCategory = by === "category" && path.length === 0 && splitBy === null;
  const drill: DrillState = { by, path, splitBy };
  const groupIds = React.useMemo(
    () => new Set(tagGroups.map((g) => g.id)),
    [tagGroups],
  );
  const tagIds = React.useMemo(() => new Set(tags.map((t) => t.id)), [tags]);
  const shownViews = React.useMemo(
    () => savedViews.filter((v) => viewIsAvailable(v, groupIds, tagIds)),
    [savedViews, groupIds, tagIds],
  );
  const currentView =
    shownViews.find((v) => showsView(v, drill, view.kind, scope)) ?? null;
  const listTitle = (b: BreakdownBy) =>
    tagGroupIdOf(b) === null
      ? LIST_TITLES[b as BaseBreakdownBy]
      : breakdownLabel(b, tagGroups);
  const { currency } = insights;
  const { scheme, category } = useTokens();
  const fmt = React.useMemo(
    () => ({
      currency,
      locale: money.locale,
      showDecimals: money.showDecimals,
      scheme,
      palette: category,
    }),
    [currency, money.locale, money.showDecimals, scheme, category],
  );

  // One read of raw lines feeds the category trends, the comparison, payees and the monthly cash flow.
  const months = React.useMemo(
    () => cashFlowMonths(period, today, periodSettings),
    [period, today, periodSettings],
  );
  const linesRange = React.useMemo(() => {
    const trend = trendsRange(period);
    const cash = cashFlowRange(months);
    return {
      from: trend.from < cash.from ? trend.from : cash.from,
      to: period.to > cash.to ? period.to : cash.to,
    };
  }, [period, months]);
  const lines = useInsightLines(linesRange, scope);
  const trends = React.useMemo(
    () => categoryTrends(lines.lines, kind, period, today, lines.ctx),
    [lines, kind, period, today],
  );
  const comparison = React.useMemo(
    () => comparePeriods(lines.lines, kind, period, today, lines.ctx),
    [lines, kind, period, today],
  );
  const cashFlow = React.useMemo(
    () => monthlyCashFlow(lines.lines, months, period, today, lines.ctx),
    [lines, months, period, today],
  );
  const years = React.useMemo<YearRow[]>(() => {
    if (!view.all) return [];
    const spans: Period[] = [];
    let y = periodFor("year", allFrom, periodSettings);
    while (y.from <= today && spans.length < 60) {
      spans.push(y);
      y = periodFor("year", addMonths(y.from, 12), periodSettings);
    }
    const totals = monthlyTotals(lines.lines, spans, lines.ctx);
    const first = totals.findIndex(
      (t, i) => spans[i]!.from >= allFrom || t.income > 0 || t.spent > 0,
    );
    const shownSpans = first < 0 ? [] : spans.slice(first);
    const shownTotals = first < 0 ? [] : totals.slice(first);
    const rows = shownTotals.map((t, i) => {
      const span = shownSpans[i]!;
      return {
        key: t.key,
        label: periodLabel(span),
        income: t.income,
        spent: t.spent,
        months: monthsCovered(span.from > allFrom ? span.from : allFrom, span.to < today ? span.to : today),
        current: span.to >= today,
      };
    });
    const perCategory = shownSpans.map((span) => totalsByCategory(lines.lines, "expense", span, lines.ctx));
    return rows.map((row, i): YearRow => {
      const before = rows[i - 1];
      if (!before) return row;
      const now = perCategory[i]!;
      const was = perCategory[i - 1]!;
      const movers = [...now.entries()]
        .map(([id, total]) => ({
          name: lines.categories.get(id)?.name ?? "Uncategorised",
          change: Math.round(total / Math.max(1, row.months) - (was.get(id) ?? 0) / Math.max(1, before.months)),
        }))
        .filter((m) => m.change > 0)
        .sort((a, b) => b.change - a.change)
        .slice(0, 3);
      return { ...row, movers, previousLabel: before.label };
    });
  }, [view.all, allFrom, today, periodSettings, lines]);
  const context = React.useMemo<InsightsContext>(
    () => ({ period, kind, scope }),
    [period, kind, scope],
  );
  const before = previousName(period);

  const donut = React.useMemo(
    () =>
      byCategory
        ? donutData(insights, fmt)
        : breakdownDonut(breakdown.slices, fmt),
    [byCategory, insights, breakdown.slices, fmt],
  );
  const rawKey =
    selection === null
      ? null
      : "key" in selection
        ? selection.key
        : byCategory
          ? keyForName(insights, selection.name)
          : null;
  const selectedKey =
    rawKey !== null && donut.some((d) => d.key === rawKey) ? rawKey : null;
  const rows = React.useMemo<CategoryListItem[]>(
    () =>
      listItems(insights, selectedKey).map((item) => {
        const trend = trends.get(categoryKeyOf(item.id));
        return !view.all && trend && trend.spark.some((v) => v > 0)
          ? {
              ...item,
              trend: trendBadge(trend, kind, before, {
                currency,
                locale: money.locale,
              }),
            }
          : item;
      }),
    [insights, selectedKey, trends, kind, before, currency, money.locale, view.all],
  );
  const visibleRows =
    showAll || selectedKey !== null ? rows : rows.slice(0, LIST_LIMIT);
  const slices = React.useMemo(
    () => selectedSlices(breakdown.slices, selectedKey),
    [breakdown.slices, selectedKey],
  );

  const delta =
    insights.previousTotal > 0
      ? deltaLine(insights.delta, period, kind, {
          currency,
          locale: money.locale,
        })
      : null;
  const [deltaAsAmount, setDeltaAsAmount] = React.useState(false);
  const forward = !view.all && canStepForward(view, today, periodSettings);

  // Period change crossfades 200 ms; the charts themselves do not replay their intro.
  const reduced = useReducedMotion();
  const fade = useSharedValue(1);
  const dataKey = `${period.from}:${period.to}:${kind}:${scope.accountId ?? ""}:${scope.tagId ?? ""}`;
  React.useEffect(() => {
    if (reduced) return;
    fade.value = 0.3;
    fade.value = withTiming(1, { duration: 200 });
  }, [dataKey, fade, reduced]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const reset = () => {
    setSelection(null);
    setShowAll(false);
  };
  const step = (direction: 1 | -1) => {
    if (view.all || (direction === 1 && !forward)) return;
    setView((current) => stepView(current, direction, periodSettings));
    reset();
  };
  const editCustom = () => {
    openRange({
      initial: { from: period.from, to: period.to },
      onApply: (range) => {
        setView((current) => ({ ...current, type: "custom", custom: range }));
        reset();
      },
    });
    router.push("/insights-range" as Href);
  };
  const changeType = (type: PeriodChoice) => {
    if (type === mode) return;
    if (type === "all") {
      setView((current) => ({ ...current, all: true, type: "custom", custom: { from: allFrom, to: today } }));
      reset();
      return;
    }
    if (type === "custom") {
      const from = view.custom?.from ?? addDays(today, -29);
      const to = view.custom?.to ?? today;
      setView((current) => ({
        ...current,
        all: false,
        type: "custom",
        custom: { from, to },
      }));
      reset();
      openRange({
        initial: { from, to },
        onApply: (range) =>
          setView((current) => ({ ...current, type: "custom", custom: range })),
      });
      router.push("/insights-range" as Href);
      return;
    }
    setView((current) => ({
      ...current,
      all: false,
      type,
      anchor: current.type === "custom" ? today : current.anchor,
    }));
    reset();
  };
  const changeKind = (next: InsightsKind) => {
    if (next === view.kind) return;
    setView((current) => ({ ...current, kind: next }));
    reset();
  };
  const changeBy = (next: BreakdownBy) => {
    if (next === by) return;
    haptic("selection");
    setBy(next);
    if (splitBy === next) setSplitBy(null);
    setSelection(null);
  };
  const applyDrill = (next: DrillState) => {
    setBy(next.by);
    setPath(next.path);
    setSplitBy(next.splitBy);
    setSelection(null);
  };
  const drillSlice = (slice: BreakdownSlice) => {
    const next = drillInto(drill, slice);
    if (next === null) return;
    haptic("selection");
    applyDrill(next);
  };
  const saveView = () => {
    haptic("success");
    setSavedViews(
      addSavedView(savedViews, {
        id: newId(),
        name: viewName(drill, tagGroups),
        by,
        path,
        splitBy,
        kind: view.kind,
        accountId: scope.accountId ?? null,
        tagId: scope.tagId ?? null,
      }),
    );
  };
  const removeView = (id: string) => {
    haptic("selection");
    setSavedViews(removeSavedView(savedViews, id));
  };
  const applyView = (saved: SavedView) => {
    haptic("selection");
    applyDrill({ by: saved.by, path: saved.path, splitBy: saved.splitBy });
    setView((current) => ({ ...current, kind: saved.kind }));
    setScope((current) => ({
      ...current,
      accountId: saved.accountId,
      tagId: saved.tagId,
    }));
    setShowAll(false);
  };
  const changeScope = (next: InsightsScope) => {
    setScope(next);
    reset();
  };
  const openCategoryId = (id: string, categoryKind: "expense" | "income") =>
    router.push({
      pathname: "/category/[id]",
      params: {
        id,
        from: period.from,
        to: period.to,
        type: period.type,
        kind: categoryKind,
      },
    });
  const openSlice = (slice: BreakdownSlice) => {
    const target = slice.target;
    if (target === null) return;
    if (target.type === "category") openCategoryId(target.id, kind);
    else if (target.type === "tag")
      router.push({ pathname: "/tags/[id]", params: { id: target.id } });
    else router.push({ pathname: "/accounts/[id]", params: { id: target.id } });
  };
  const openCategory = (item: CategoryListItem) => {
    if (item.id !== null) openCategoryId(item.id, kind);
  };
  const jumpToCurrent = () => {
    haptic("selection");
    setView((current) => ({ ...current, anchor: today }));
    reset();
  };

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((event) => {
      if (event.translationX < -60) step(1);
      else if (event.translationX > 60) step(-1);
    });

  const analyzer = useAnalyzer(periodSettings);
  const budgets = useBudgets();
  const overall = budgets.find(
    (b) =>
      b.budget.scope === "all" &&
      b.budget.period === "monthly" &&
      b.budget.currency === currency,
  );
  const overallBudget = overall ? Math.max(0, overall.available) : 0;
  const showAnalyzer =
    view.kind !== "income" &&
    period.type === "month" &&
    today >= period.from &&
    today <= period.to &&
    !scope.accountId &&
    !scope.tagId;

  const decimals = money.showDecimals ? undefined : 0;
  const total = formatMoney(insights.total, currency, {
    locale: money.locale,
    decimals,
  });

  return (
    <View className="flex-1 bg-bg">
      <TopWash />
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={100}
        onScroll={(e) => {
          revealIfNear(e);
          reveal.onScroll();
        }}
      >
        <ScrollRevealProvider value={reveal.register}>
        <PeriodControls
          yearLabel={taxStart === 1 ? "Year" : "FY"}
          type={mode}
          label={view.all ? `Since ${periodLabel(periodFor("month", allFrom, periodSettings))}` : periodLabel(period)}
          canForward={forward}
          onType={changeType}
          onStep={step}
          onEditCustom={editCustom}
          onJumpToCurrent={jumpToCurrent}
        />
        <ScopeBar
          scope={scope}
          onChange={changeScope}
          leading={<KindMenu kind={view.kind} onChange={changeKind} />}
        />
        <Animated.View style={fadeStyle}>
          <GestureDetector gesture={swipe}>
            <View collapsable={false}>
              {view.all ? (
                <View className="pt-2">
                  <AllTimeSummary
                    income={income.total}
                    spent={spending.total}
                    months={monthsCovered(allFrom, today)}
                    years={years}
                    yearTitle={taxStart === 1 ? "By year" : "By financial year"}
                    currency={currency}
                    locale={money.locale}
                    decimals={decimals}
                  />
                </View>
              ) : (
              <View className="px-4 pb-1 pt-4">
                {both ? (
                  <BothHero
                    spent={spending.total}
                    earned={income.total}
                    currency={currency}
                    locale={money.locale}
                    decimals={decimals}
                  />
                ) : (
                  <View className="pt-1">
                    <Text variant="subhead" tone="secondary">
                      {kind === "income" ? "Earned" : "Spent"}
                    </Text>
                    <Amount
                      value={total}
                      variant="hero"
                      animate="intro"
                      accessibilityLabel={formatMoneyForSpeech(
                        insights.total,
                        currency,
                        { sign: "none", locale: money.locale },
                      )}
                    />
                  </View>
                )}
                <View className={both ? "" : "h-5"}>
                  {delta && !both && !view.all ? (
                    <Pressable
                      role="button"
                      accessibilityLabel={deltaAsAmount && delta.alt ? delta.alt : delta.text}
                      accessibilityHint={`Shows the ${deltaAsAmount ? "percent" : "amount"}`}
                      scale={1}
                      dimTo={0.6}
                      hitSlop={{ top: 8, bottom: 8, right: 16 }}
                      onPress={() => {
                        haptic("selection");
                        setDeltaAsAmount((v) => !v);
                      }}
                      className="self-start"
                    >
                      <Animated.View
                        key={deltaAsAmount ? "amount" : "percent"}
                        entering={FadeIn.duration(200)}
                      >
                        <Text
                          variant="footnote"
                          tone={delta.good ? "income" : "secondary"}
                          numeric
                        >
                          {deltaAsAmount && delta.alt ? delta.alt : delta.text}
                        </Text>
                      </Animated.View>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              )}
              {showAnalyzer ? (
                <Stagger index={1}>
                  <ChapterLabel title="This month" />
                  <AnalyzerSection
                    part="normal"
                    analyzer={analyzer}
                    budget={overallBudget}
                    weekStart={periodSettings.weekStart}
                    locale={money.locale}
                    showDecimals={money.showDecimals}
                  />
                </Stagger>
              ) : null}
              <Stagger index={1}>
                <SectionHeader
                  title={breakdownTitle(by, kind, tagGroups)}
                  actionLabel={kind === "expense" ? "See as map" : undefined}
                  onAction={() => router.push("/explore/map")}
                />
                <Reveal>
<Card className="mx-4 items-center px-0 pb-2 pt-3">
                  <ViewsRow
                    views={shownViews}
                    currentId={currentView?.id ?? null}
                    onApply={applyView}
                    onSave={saveView}
                    onRemove={removeView}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="self-stretch"
                    contentContainerClassName="gap-2 px-3 pb-4"
                    accessibilityLabel="Break down by"
                  >
                    {[
                      ...BREAKDOWN_BYS,
                      ...tagGroups.map((g) => tagGroupBy(g.id)),
                    ].map((option) => (
                      <Chip
                        key={option}
                        label={breakdownLabel(option, tagGroups)}
                        selected={option === by}
                        onPress={() => changeBy(option)}
                      />
                    ))}
                    <SplitChip
                      splitBy={splitBy}
                      options={splitOptions(by, tagGroups)}
                      groups={tagGroups}
                      onChange={(next) => {
                        haptic("selection");
                        setSplitBy(next);
                      }}
                    />
                  </ScrollView>
                  <Donut
                    data={donut}
                    selectedKey={selectedKey}
                    onSelect={(key) =>
                      setSelection(key === null ? null : { key })
                    }
                    accessibilityLabel={
                      byCategory
                        ? summaryLabel(insights, kind)
                        : breakdownSummary(breakdown.slices, by, kind, tagGroups)
                    }
                    emptyLabel="Nothing yet"
                  />
                </Card>
</Reveal>
              </Stagger>
            </View>
          </GestureDetector>

          <SectionHeader
            title={listTitle(by)}
            actionLabel={selectedKey !== null ? "Show all" : undefined}
            onAction={() => setSelection(null)}
          />
          <Crumbs path={path} onBack={(index) => applyDrill(backTo(drill, index))} />
          <Reveal>
          <Card className="mx-4 p-0">
            {!byCategory && slices.length > 0 ? (
              <BreakdownList
                key={`${by}:${path.length}`}
                slices={slices}
                currency={currency}
                locale={money.locale}
                showDecimals={money.showDecimals}
                onOpen={openSlice}
                canDrill={(slice) => drillInto(drill, slice) !== null}
                onDrill={drillSlice}
              />
            ) : rows.length === 0 || !byCategory ? (
              <Text
                variant="callout"
                tone="secondary"
                className="py-8 text-center"
              >
                Nothing in this period
              </Text>
            ) : (
              <>
                <CategoryList
                  items={visibleRows}
                  currency={currency}
                  locale={money.locale}
                  showDecimals={money.showDecimals}
                  onPress={openCategory}
                />
                {visibleRows.length < rows.length ? (
                  <Pressable
                    role="button"
                    scale={1}
                    accessibilityLabel={`Show all ${rows.length} categories`}
                    onPress={() => {
                      haptic("selection");
                      setShowAll(true);
                    }}
                    className="h-11 justify-center border-t border-separator px-4 active:bg-fill"
                  >
                    <Text variant="callout" tone="accent">
                      {`Show all ${rows.length}`}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </Card>
          </Reveal>

          {showsChapter("trend") ? (
            <View onLayout={(e) => scrollToLinked("trend", e)}>
              <ChapterLabel title="Trends" />
            <Reveal>
<TrendSection
              insights={insights}
              period={period}
              kind={kind}
              scope={scope}
              by={by}
              today={today}
              settings={periodSettings}
              locale={money.locale}
            />
</Reveal>
              {!view.all && (comparison.current > 0 || comparison.previous > 0) ? (
                <Reveal>
<CompareCard
                comparison={comparison}
                kind={kind}
                categories={lines.categories}
                currency={currency}
                locale={money.locale}
                previousName={before}
                onOpenCategory={(id) => openCategoryId(id, kind)}
              />
</Reveal>
              ) : null}
            </View>
          ) : null}
          {showsChapter("flow") ? (
            <View onLayout={(e) => scrollToLinked("flow", e)}>
              <ChapterLabel title="Cash flow" />
            <>
              <Reveal>
<FlowCard
                income={income}
                spending={spending}
                currency={currency}
                locale={money.locale}
                onOpenCategory={openCategoryId}
              />
</Reveal>
              {cashFlow.income > 0 || cashFlow.spent > 0 ? (
                <Reveal>
<CashFlowCard
                  flow={cashFlow}
                  currency={currency}
                  locale={money.locale}
                />
</Reveal>
              ) : null}
              {spending.total === 0 && income.total === 0 ? (
                <Text
                  variant="callout"
                  tone="secondary"
                  className="py-10 text-center"
                >
                  Nothing in this period
                </Text>
              ) : null}
            </>
            </View>
          ) : null}
          {showsChapter("payees") ? (
            <View onLayout={(e) => scrollToLinked("payees", e)}>
              <ChapterLabel title="Payees" />
              {showAnalyzer ? (
                <AnalyzerSection
                  part="habits"
                  analyzer={analyzer}
                  budget={overallBudget}
                  weekStart={periodSettings.weekStart}
                  locale={money.locale}
                  showDecimals={money.showDecimals}
                />
              ) : null}
            <PayeesCard
              data={lines}
              context={context}
              locale={money.locale}
              showDecimals={money.showDecimals}
            />
            </View>
          ) : null}
          {showsChapter("worth") ? (
            <View onLayout={(e) => scrollToLinked("worth", e)}>
              <ChapterLabel title="Net worth" />
            <Reveal>
<NetWorthCard
              period={period}
              today={today}
              settings={periodSettings}
              locale={money.locale}
              initialStacked={firstParam(params.worth) === "stacked"}
            />
</Reveal>
            </View>
          ) : null}

          <InvestmentsChapter label={<ChapterLabel title="Investments" />} />

          <ChapterLabel title="More" />
          <View className="gap-3 px-4 pt-2">
            <ReportEntryRow />
            <ReviewEntryCards />
          </View>
        </Animated.View>
        </ScrollRevealProvider>
      </ScrollView>
    </View>
  );
}

/** Calendar months touched by a range of day keys, both ends included. */
function monthsCovered(from: DateKey, to: DateKey) {
  const [fy, fm] = from.split("-").map(Number) as [number, number];
  const [ty, tm] = to.split("-").map(Number) as [number, number];
  return Math.max(1, (ty - fy) * 12 + (tm - fm) + 1);
}
