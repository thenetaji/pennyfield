import { Stack, useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import {
  EmptyState,
  IconTile,
  Card,
  ListGroup,
  ListRow,
  Pressable,
  SegmentedControl,
  Text,
} from "@pennyfield/ui";
import {
  useSettings,
  useTagGroups,
  useTags,
  useTagTotals,
  useTodayKey,
} from "@/data/hooks";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import { AppIcon } from "@pennyfield/icons";
import { ALL_DATES, periodFor, periodLabel } from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { Stagger } from "@pennyfield/motion";
import { pressScale, useTokens } from "@pennyfield/theme";

import { groupSummary, tagColorKey } from "./model";

const SCOPES = ["Month", "All time"] as const;

/** Tag groups, then every tag with its spend and count for the month or all time. */
export function TagsScreen() {
  const router = useRouter();
  const { colors } = useTokens();
  const money = useMoneyContext();
  const settings = useSettings();
  const today = useTodayKey();
  const [scope, setScope] = React.useState(0);
  const period = React.useMemo(
    () =>
      scope === 0
        ? periodFor("month", today, {
            weekStart: settings.week_start,
            monthStart: settings.month_start,
          })
        : { type: "custom" as const, ...ALL_DATES },
    [scope, today, settings.week_start, settings.month_start],
  );
  const totals = useTagTotals(period);
  const groups = useTagGroups();
  const tags = useTags();
  const decimals = money.showDecimals ? undefined : 0;

  if (totals.length === 0) {
    return (
      <View className="flex-1 justify-center bg-bg pb-24">
        <Stack.Screen options={{ title: "Tags" }} />
        <EmptyState
          title="No tags"
          message="Tags group payments across categories, like a trip or an event. Add them from Tags when you add a payment."
          icon="tag"
        />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 pb-12 pt-2"
    >
      <Stack.Screen options={{ title: "Tags" }} />
      <Stagger index={0} className="gap-2 px-4">
        <SegmentedControl
          values={SCOPES}
          selectedIndex={scope}
          onChange={setScope}
          accessibilityLabel="Period"
        />
        <Text variant="footnote" tone="secondary" className="px-1">
          {scope === 0 ? periodLabel(period) : "Since the start"}
        </Text>
      </Stagger>
      <Stagger index={1}>
        <ListGroup
          header="Groups"
          footer="Group tags that answer one question, like who it was for or which project. Insights can then break spending down by the group."
        >
          {groups.map((g) => (
            <ListRow
              key={g.id}
              label={g.name}
              subtitle={`${tags.filter((t) => t.groupId === g.id).length} tags · ${groupSummary(g, tags)}`}
              chevron
              onPress={() =>
                router.push({ pathname: "/tags/group/[id]", params: { id: g.id } })
              }
            />
          ))}
          <ListRow
            label="New group"
            onPress={() =>
              router.push({ pathname: "/tags/group/[id]", params: { id: "new" } })
            }
          />
        </ListGroup>
      </Stagger>
      <Stagger index={2}>
        <Card className="mx-4 p-0">
          {totals.map((t, i) => (
            <Pressable
              key={t.tag.id}
              role="button"
              accessibilityLabel={`${t.tag.name}, ${formatMoney(t.spent, t.currency, { locale: money.locale, sign: "none", decimals })}, ${t.count} transactions`}
              scale={pressScale.row}
              onPress={() =>
                router.push({
                  pathname: "/tags/[id]",
                  params: { id: t.tag.id },
                })
              }
              className="min-h-[60px] flex-row items-center gap-3 bg-surface px-4 py-2"
            >
              <IconTile icon="tag" color={tagColorKey(t.tag.color)} />
              <View className="min-w-0 flex-1">
                <Text variant="body" numberOfLines={1}>
                  {t.tag.name}
                </Text>
                <Text variant="subhead" tone="secondary" numberOfLines={1}>
                  {t.count === 0
                    ? "No activity"
                    : t.count === 1
                      ? "1 transaction"
                      : `${t.count} transactions`}
                </Text>
              </View>
              <Text
                variant="body"
                numeric
                tone={t.spent > 0 ? "default" : "tertiary"}
                className="font-medium"
              >
                {formatMoney(t.spent, t.currency, {
                  locale: money.locale,
                  sign: "none",
                  decimals,
                })}
              </Text>
              <AppIcon
                name="chevron-right"
                size={13}
                color={colors.textTertiary}
              />
              {i < totals.length - 1 ? (
                <View
                  pointerEvents="none"
                  style={{
                    left: 66,
                    height: StyleSheet.hairlineWidth,
                    backgroundColor: colors.separator,
                  }}
                  className="absolute bottom-0 right-0"
                />
              ) : null}
            </Pressable>
          ))}
        </Card>
      </Stagger>
    </ScrollView>
  );
}
