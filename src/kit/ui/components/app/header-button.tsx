import type { NativeStackNavigationOptions } from "expo-router";
import * as React from "react";
import { StyleSheet, View } from "react-native";

import { AppIcon } from "@pennyfield/icons";
import { Pressable } from "../ui/pressable";
import { BarActionButton, isBarAction, type BarAction } from "./sheet-bar";
import { glassControl, useTokens } from "@pennyfield/theme";

type HeaderButtonProps = { symbol: string; label: string; onPress: () => void };

/** See-through 34 pt circle with a 17 pt glyph; never accent-coloured. */
function HeaderButton({ symbol, label, onPress }: HeaderButtonProps) {
  const { colors, isDark } = useTokens();
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      hitSlop={6}
      haptic="light"
      scale={0.92}
      onPress={onPress}
      className="mx-0.5 h-11 w-11 items-center justify-center"
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          borderWidth: StyleSheet.hairlineWidth * 2,
          ...glassControl(isDark),
        }}
        className="items-center justify-center"
      >
        <AppIcon name={symbol} size={17} color={colors.text} />
      </View>
    </Pressable>
  );
}

export { HeaderButton };
export type { HeaderButtonProps };

type BarItem = React.ReactElement | BarAction;

/** iOS draws text actions itself, so they size to their label and get the system's glass. */
function nativeItem(item: BarItem) {
  if (!isBarAction(item)) return { type: "custom" as const, element: item, hidesSharedBackground: true };
  return {
    type: "button" as const,
    label: item.label,
    onPress: item.onPress,
    disabled: item.disabled,
    variant: item.primary ? ("done" as const) : ("plain" as const),
    accessibilityLabel: item.accessibilityLabel ?? item.label,
  };
}

/** Web and Android draw the same items in a row. */
function drawn(items: readonly BarItem[]) {
  if (items.length === 0) return null;
  return (
    <View className="flex-row items-center">
      {items.map((item, i) =>
        isBarAction(item) ? <BarActionButton key={i} action={item} /> : <React.Fragment key={i}>{item}</React.Fragment>,
      )}
    </View>
  );
}

const asList = (items: BarItem | readonly BarItem[] | null): readonly BarItem[] =>
  items === null ? [] : Array.isArray(items) ? items : [items as BarItem];

/**
 * Header items for either side. Pass `{ label, onPress, primary }` for text actions (Cancel, Done, Edit): on iOS
 * they become system buttons, which size themselves, so a label is never cut off. Elements such as
 * `HeaderButton` circles render as drawn, without iOS 26's shared glass capsule.
 */
function barLeft(
  items: BarItem | readonly BarItem[] | null,
): Pick<NativeStackNavigationOptions, "headerLeft" | "unstable_headerLeftItems"> {
  const list = asList(items);
  return {
    headerLeft: () => drawn(list),
    unstable_headerLeftItems: () => list.map(nativeItem),
  };
}
function barRight(
  items: BarItem | readonly BarItem[] | null,
): Pick<NativeStackNavigationOptions, "headerRight" | "unstable_headerRightItems"> {
  const list = asList(items);
  return {
    headerRight: () => drawn(list),
    unstable_headerRightItems: () => list.map(nativeItem),
  };
}

export { barLeft, barRight };
export type { BarItem };
