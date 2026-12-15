import * as React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Text } from "../ui/text";

/** A text button in a bar: Cancel, Done, Save. `primary` is the bold one that finishes the task. */
type BarAction = {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
};

function isBarAction(side: unknown): side is BarAction {
  return typeof side === "object" && side !== null && "label" in side && "onPress" in side;
}

function BarActionButton({ action }: { action: BarAction }) {
  return (
    <Button
      variant={action.primary ? "barPrimary" : "barSecondary"}
      size="sm"
      disabled={action.disabled}
      onPress={action.onPress}
      accessibilityLabel={action.accessibilityLabel ?? action.label}
    >
      {/* Button's press animation owns its opacity, so a disabled action dims its label instead. */}
      <Text variant={action.primary ? "headline" : "body"} style={action.disabled ? { opacity: 0.4 } : undefined}>
        {action.label}
      </Text>
    </Button>
  );
}

function renderSide(side: BarAction | React.ReactNode) {
  return isBarAction(side) ? <BarActionButton action={side} /> : side;
}

/**
 * The bar at the top of an in-content sheet: an action each side and a title between. The sides take the width
 * their labels need, and the title centres in what is left, so a longer word or larger text never gets cut.
 */
function SheetBar({
  title,
  left,
  right,
  className,
  style,
}: {
  title?: string;
  left?: BarAction | React.ReactNode;
  right?: BarAction | React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [leftWidth, setLeftWidth] = React.useState(0);
  const [rightWidth, setRightWidth] = React.useState(0);
  return (
    <View className={cn("h-12 flex-row items-center justify-between px-2", className)} style={style}>
      {title ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { alignItems: "center", justifyContent: "center", paddingHorizontal: Math.max(leftWidth, rightWidth) + 12 },
          ]}
        >
          <Text variant="headline" accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        </View>
      ) : null}
      <View onLayout={(e) => setLeftWidth(e.nativeEvent.layout.width)}>{renderSide(left)}</View>
      <View onLayout={(e) => setRightWidth(e.nativeEvent.layout.width)}>{renderSide(right)}</View>
    </View>
  );
}

export { BarActionButton, SheetBar, isBarAction };
export type { BarAction };
