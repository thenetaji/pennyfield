import * as React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import { IconTile, Pressable, Text } from "@pennyfield/ui";
import type { BreakdownSlice, SlicePart } from "@/data/hooks";
import { formatMoney, formatMoneyForSpeech } from "@pennyfield/money";
import { durations, useTokens } from "@pennyfield/theme";

import { asColorKey } from "./breakdown-model";
import { ShareBar } from "./share-bar";

type Money = {
  currency: string;
  locale?: string;
  showDecimals: boolean;
};

type RowProps = Money & {
  slice: BreakdownSlice;
  nested?: boolean;
  last: boolean;
  /** Group rows: whether the member categories are showing. */
  expanded?: boolean;
  /** The row goes one level down when pressed. */
  drills?: boolean;
  /** Largest amount among the rows at this level; bars scale to it. */
  max: number;
  onPress?: () => void;
};

const countLabel = (count: number) =>
  count === 1 ? "1 transaction" : `${count} transactions`;

/** "Self 80% · Family 20%": the two largest parts of a split row. */
export const partsCaption = (parts: readonly SlicePart[]): string =>
  parts
    .slice(0, 2)
    .map((p) => `${p.name} ${p.percent}%`)
    .join(" · ");

/** A row's share bar cut into its parts, each in its own colour. The bar's length is still the row's share. */
function PartsBar({
  parts,
  amount,
  max,
}: {
  parts: readonly SlicePart[];
  amount: number;
  max: number;
}) {
  const { colors, category } = useTokens();
  const length = max > 0 ? Math.max((amount / max) * 100, amount > 0 ? 2 : 0) : 0;
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  return (
    <View
      className="mt-1.5 h-1 overflow-hidden rounded-full"
      style={{ backgroundColor: colors.fill }}
    >
      <View style={{ width: `${length}%`, height: 4 }} className="flex-row">
        {parts.map((p, i) => (
          <View
            key={p.key}
            style={{
              flex: total > 0 ? p.amount / total : 0,
              height: 4,
              marginLeft: i === 0 ? 0 : 1,
              backgroundColor: category[asColorKey(p.color)],
            }}
          />
        ))}
      </View>
    </View>
  );
}

function Row({
  slice,
  nested = false,
  last,
  expanded,
  drills = false,
  max,
  onPress,
  currency,
  locale,
  showDecimals,
}: RowProps) {
  const { colors, category } = useTokens();
  const color = asColorKey(slice.color);
  const amount = formatMoney(slice.amount, currency, {
    locale,
    decimals: showDecimals ? undefined : 0,
  });
  const tile = nested ? 28 : 38;
  const inset = nested ? 52 + tile + 12 - 16 : 64;
  const grouped = slice.children.length > 0;
  return (
    <Pressable
      role="button"
      disabled={!onPress}
      accessibilityState={grouped && !drills ? { expanded } : undefined}
      accessibilityHint={drills ? "Shows what is inside" : undefined}
      accessibilityLabel={`${slice.name}, ${formatMoneyForSpeech(slice.amount, currency, { sign: "none", locale })}, ${slice.percent} percent, ${countLabel(slice.count)}${slice.parts.length > 0 ? `, ${partsCaption(slice.parts)}` : ""}`}
      onPress={onPress}
      scale={1}
      className="flex-row items-center bg-surface py-2.5 pr-4 active:bg-fill"
      style={{ minHeight: nested ? 52 : 60, paddingLeft: nested ? 52 : 16 }}
    >
      <IconTile icon={slice.icon} color={color} size={tile} />
      <View className="ml-3 flex-1">
        <Text variant={nested ? "callout" : "body"} numberOfLines={1}>
          {slice.name}
        </Text>
        {nested ? null : slice.parts.length > 0 ? (
          <PartsBar parts={slice.parts} amount={slice.amount} max={max} />
        ) : (
          <ShareBar amount={slice.amount} max={max} color={category[color]} />
        )}
        {!nested && slice.parts.length > 0 ? (
          <Text
            variant="caption"
            tone="tertiary"
            className="mt-1"
            numberOfLines={1}
          >
            {partsCaption(slice.parts)}
          </Text>
        ) : grouped || nested ? (
          <Text variant="caption" tone="tertiary" className="mt-1">
            {grouped
              ? `${slice.children.length} ${slice.children.length === 1 ? "category" : "categories"}`
              : countLabel(slice.count)}
          </Text>
        ) : null}
      </View>
      <View className="ml-4 items-end" style={{ minWidth: 72 }}>
        <Text
          variant={nested ? "callout" : "body"}
          numeric
          numberOfLines={1}
          className="font-medium"
        >
          {amount}
        </Text>
        <Text variant="footnote" tone="tertiary" numeric>
          {`${slice.percent}%`}
        </Text>
      </View>
      {last ? null : (
        <View
          pointerEvents="none"
          style={{
            left: inset,
            height: StyleSheet.hairlineWidth,
            backgroundColor: colors.separator,
          }}
          className="absolute bottom-0 right-0"
        />
      )}
    </Pressable>
  );
}

type BreakdownListProps = Money & {
  slices: readonly BreakdownSlice[];
  onOpen: (slice: BreakdownSlice) => void;
  /** Rows that go one level down instead of opening or expanding. */
  canDrill?: (slice: BreakdownSlice) => boolean;
  onDrill?: (slice: BreakdownSlice) => void;
};

/**
 * One row per slice: icon, name, share bar (scaled to the largest row), amount and percent. A group row toggles its member categories
 * underneath; rows with a screen (category, tag, account) open it.
 */
function BreakdownList({
  slices,
  onOpen,
  canDrill,
  onDrill,
  ...money
}: BreakdownListProps) {
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  const max = slices.reduce((m, s) => Math.max(m, s.amount), 0);
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <>
      {slices.map((slice, index) => {
        const drills = !!onDrill && (canDrill?.(slice) ?? false);
        const grouped = !drills && slice.children.length > 0;
        const expanded = grouped && open.has(slice.key);
        const last = index === slices.length - 1;
        return (
          <Animated.View
            key={slice.key}
            layout={LinearTransition.duration(durations.row)}
          >
            <Row
              {...money}
              slice={slice}
              max={max}
              last={last && !expanded}
              expanded={expanded}
              drills={drills}
              onPress={
                drills
                  ? () => onDrill?.(slice)
                  : grouped
                  ? () => toggle(slice.key)
                  : slice.target
                    ? () => onOpen(slice)
                    : undefined
              }
            />
            {expanded
              ? slice.children.map((child, i) => (
                  <Row
                    {...money}
                    key={child.key}
                    slice={child}
                    max={slice.children[0]?.amount ?? 0}
                    nested
                    last={last && i === slice.children.length - 1}
                    onPress={child.target ? () => onOpen(child) : undefined}
                  />
                ))
              : null}
          </Animated.View>
        );
      })}
    </>
  );
}

export { BreakdownList };
