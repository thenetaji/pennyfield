import * as React from "react";
import { View } from "react-native";
import { useAnimatedReaction } from "react-native-reanimated";
import { runOnJS } from "react-native-worklets";
import { Bar, BarGroup, CartesianChart, useChartPressState } from "victory-native";

import { useTokens } from "@pennyfield/theme";

import { useChartFont } from "./use-chart-font";

export type SpendBarsProps = {
  /** `value` is the main bar; `second`, when given, draws a second bar beside it (income next to spending). */
  data: readonly { key: string; value: number; second?: number }[];
  /** Colour of the second bar; paired bars only. */
  secondColor?: string;
  /** Bar drawn brighter (the biggest day). Single bars only. */
  highlightIndex?: number;
  /** Labels under the bars, e.g. month names. */
  xLabel?: (key: string) => string;
  /** A bar was pressed and released. */
  onPick: (index: number) => void;
  height?: number;
};

const CORNERS = { topLeft: 3, topRight: 3 };

/** Bars drawn with Victory Native: they spring in, and pressing one picks it. */
export function SpendBars({ data, secondColor, highlightIndex, xLabel, onPick, height = 84 }: SpendBarsProps) {
  const { colors } = useTokens();
  const font = useChartFont(11, "regular");
  const paired = secondColor !== undefined;
  const { state, isActive } = useChartPressState({ x: "", y: { value: 0, second: 0 } });
  const rows = React.useMemo(() => data.map((d) => ({ key: d.key, value: d.value, second: d.second ?? 0 })), [data]);

  useAnimatedReaction(
    () => isActive,
    (active, was) => {
      if (was && !active && state.matchedIndex.value >= 0) runOnJS(onPick)(state.matchedIndex.value);
    },
  );

  return (
    <View style={{ height }}>
      <CartesianChart
        data={rows}
        xKey="key"
        yKeys={["value", "second"]}
        chartPressState={state}
        domainPadding={{ left: 8, right: 8, top: 8 }}
        frame={{ lineWidth: 0 }}
        xAxis={{
          lineWidth: 0,
          font: xLabel ? font : null,
          labelColor: colors.textTertiary,
          tickCount: Math.min(6, rows.length),
          formatXLabel: (key) => (xLabel ? xLabel(String(key)) : ""),
        }}
        yAxis={[{ lineWidth: 0 }]}
      >
        {({ points, chartBounds }) =>
          paired ? (
            <BarGroup chartBounds={chartBounds} betweenGroupPadding={0.35} withinGroupPadding={0.15} roundedCorners={CORNERS}>
              <BarGroup.Bar points={points.value} color={colors.text} animate={{ type: "spring" }} />
              <BarGroup.Bar points={points.second} color={secondColor} animate={{ type: "spring" }} />
            </BarGroup>
          ) : (
            <>
              <Bar
                points={points.value}
                chartBounds={chartBounds}
                color={highlightIndex === undefined ? colors.text : colors.textTertiary}
                innerPadding={0.3}
                roundedCorners={CORNERS}
                animate={{ type: "spring" }}
              />
              {highlightIndex !== undefined && points.value[highlightIndex] ? (
                <Bar
                  points={[points.value[highlightIndex]!]}
                  chartBounds={chartBounds}
                  barCount={points.value.length}
                  color={colors.text}
                  innerPadding={0.3}
                  roundedCorners={CORNERS}
                  animate={{ type: "spring" }}
                />
              ) : null}
            </>
          )
        }
      </CartesianChart>
    </View>
  );
}
