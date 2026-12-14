import * as React from "react";
import { View } from "react-native";
import { useAnimatedReaction } from "react-native-reanimated";
import { runOnJS } from "react-native-worklets";
import { Bar, CartesianChart, useChartPressState } from "victory-native";

import { useTokens } from "@studio/theme";

export type SpendBarsProps = {
  data: readonly { key: string; value: number }[];
  /** Bar drawn brighter (the biggest day). */
  highlightIndex?: number;
  /** A bar was pressed and released. */
  onPick: (index: number) => void;
  height?: number;
};

/** Daily spending as Victory Native bars: they spring in, and pressing one picks it. */
export function SpendBars({
  data,
  highlightIndex,
  onPick,
  height = 84,
}: SpendBarsProps) {
  const { colors } = useTokens();
  const { state, isActive } = useChartPressState({ x: "", y: { value: 0 } });
  const rows = React.useMemo(
    () => data.map((d) => ({ key: d.key, value: d.value })),
    [data],
  );

  useAnimatedReaction(
    () => isActive,
    (active, was) => {
      if (was && !active && state.matchedIndex.value >= 0)
        runOnJS(onPick)(state.matchedIndex.value);
    },
  );

  return (
    <View style={{ height }}>
      <CartesianChart
        data={rows}
        xKey="key"
        yKeys={["value"]}
        chartPressState={state}
        domainPadding={{ left: 6, right: 6, top: 8 }}
      >
        {({ points, chartBounds }) => (
          <>
            <Bar
              points={points.value}
              chartBounds={chartBounds}
              color={colors.textTertiary}
              innerPadding={0.3}
              roundedCorners={{ topLeft: 3, topRight: 3 }}
              animate={{ type: "spring" }}
            />
            {highlightIndex !== undefined && points.value[highlightIndex] ? (
              <Bar
                points={[points.value[highlightIndex]!]}
                chartBounds={chartBounds}
                barCount={points.value.length}
                color={colors.text}
                innerPadding={0.3}
                roundedCorners={{ topLeft: 3, topRight: 3 }}
                animate={{ type: "spring" }}
              />
            ) : null}
          </>
        )}
      </CartesianChart>
    </View>
  );
}
