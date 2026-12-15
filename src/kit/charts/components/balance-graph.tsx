import * as React from "react";
import { LineGraph, type GraphPoint } from "react-native-graph";

import { withAlpha } from "@pennyfield/theme";

export type BalanceGraphProps = {
  /** One balance per day, in minor units. */
  values: readonly number[];
  dates: readonly Date[];
  color: string;
  /** The point under the finger, or null when it lifts. */
  onScrub: (index: number | null) => void;
  height?: number;
};

/** A Robinhood-style balance line (react-native-graph): drag along it to read any day. */
export function BalanceGraph({
  values,
  dates,
  color,
  onScrub,
  height = 150,
}: BalanceGraphProps) {
  const points = React.useMemo<GraphPoint[]>(
    () => values.map((value, i) => ({ value, date: dates[i] ?? new Date() })),
    [values, dates],
  );
  const indexOf = React.useMemo(
    () => new Map(points.map((p, i) => [p.date.getTime(), i])),
    [points],
  );
  if (points.length < 2) return null;
  return (
    <LineGraph
      points={points}
      animated
      enablePanGesture
      panGestureDelay={0}
      color={color}
      lineThickness={2.5}
      gradientFillColors={[withAlpha(color, 0.22), withAlpha(color, 0)]}
      enableIndicator
      indicatorPulsating
      verticalPadding={12}
      onPointSelected={(p) => onScrub(indexOf.get(p.date.getTime()) ?? null)}
      onGestureEnd={() => onScrub(null)}
      style={{ width: "100%", height }}
    />
  );
}
