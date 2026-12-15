import * as React from "react";
import { View } from "react-native";

import { AppIcon } from "@pennyfield/icons";
import { OptionPicker, Pressable, Text, type Option } from "@pennyfield/ui";
import type { PeriodType } from "@pennyfield/dates";
import { haptic, useTokens } from "@pennyfield/theme";

/** "all" is everything from the first entry to today. */
export type PeriodChoice = PeriodType | "all";
const TYPES: readonly PeriodChoice[] = ["week", "month", "year", "all", "custom"];

type PeriodControlsProps = {
  type: PeriodChoice;
  label: string;
  canForward: boolean;
  onType: (type: PeriodChoice) => void;
  onStep: (direction: 1 | -1) => void;
  /** Tapping the label edits a custom range. */
  onEditCustom: () => void;
  /** "FY" when years follow the financial year. */
  yearLabel?: string;
  /** Tapping the label of a week, month or year that is not current jumps back to now. */
  onJumpToCurrent: () => void;
};

function StepButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTokens();
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      disabled={disabled}
      scale={1}
      dimTo={0.6}
      hitSlop={6}
      onPress={() => {
        haptic("selection");
        onPress();
      }}
      className="h-11 w-11 items-center justify-center"
    >
      <AppIcon
        name={symbol}
        size={18}
        color={disabled ? colors.textTertiary : colors.accent}
      />
    </Pressable>
  );
}

/**
 * One row: the period title between the steppers. Tapping the title picks Week, Month, Year, All or Custom;
 * long-pressing it jumps back to the current period, and tapping a custom range edits it.
 */
function PeriodControls({
  type,
  label,
  canForward,
  onType,
  onStep,
  onEditCustom,
  onJumpToCurrent,
  yearLabel = "Year",
}: PeriodControlsProps) {
  const { colors } = useTokens();
  const [picking, setPicking] = React.useState(false);
  const all = type === "all";
  const names: Record<PeriodChoice, string> = {
    week: "Week",
    month: "Month",
    year: yearLabel,
    all: "All time",
    custom: "Custom",
  };
  const options: readonly Option<PeriodChoice>[] = TYPES.map((value) => ({
    value,
    label: names[value],
  }));
  return (
    <View className="flex-row items-center justify-between px-2 pt-1">
      {all ? (
        <View className="h-11 w-11" />
      ) : (
        <StepButton symbol="chevron.left" label="Previous period" onPress={() => onStep(-1)} />
      )}
      <Pressable
        role="button"
        scale={0.98}
        dimTo={0.7}
        onPress={() => {
          haptic("selection");
          if (type === "custom") onEditCustom();
          else setPicking(true);
        }}
        onLongPress={type === "custom" ? () => setPicking(true) : onJumpToCurrent}
        accessibilityLabel={`${label}, ${names[type]}`}
        accessibilityHint="Changes the period"
        className="h-11 min-w-0 flex-1 flex-row items-center justify-center gap-1"
      >
        <Text variant="headline" numberOfLines={1}>
          {label}
        </Text>
        <AppIcon name="chevron.down" size={12} color={colors.textTertiary} />
      </Pressable>
      {all ? (
        <View className="h-11 w-11" />
      ) : (
        <StepButton
          symbol="chevron.right"
          label="Next period"
          disabled={!canForward}
          onPress={() => onStep(1)}
        />
      )}
      <OptionPicker
        visible={picking}
        title="Period"
        options={options}
        selected={type}
        onSelect={(value) => onType(value)}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

export { PeriodControls };
