import type { NativeStackNavigationOptions } from "expo-router";
import { Platform } from "react-native";

import { useTokens, washTop } from "@studio/theme";

/**
 * Header chrome shared by every stack: a solid `bg` header (true black in dark, paper in light),
 * no blur material, no hairline. `headerBlurEffect: 'none'` stops UIKit substituting a grey
 * system material, and `headerShadowVisible: false` removes the scroll-edge hairline.
 */
export function headerChrome(colors: {
  bg: string;
  accent: string;
  text: string;
}): NativeStackNavigationOptions {
  return {
    headerTransparent: false,
    headerBlurEffect: "none",
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.text,
    headerTitleStyle: { color: colors.text },
  };
}

type BackNav = { canGoBack(): boolean; goBack(): void };

/**
 * iOS 26 draws the back button on a glass disc that reads as a grey blob on this app's flat headers. A plain
 * chevron item without the shared background looks like the rest of the bar; the swipe-back gesture is unchanged.
 */
export function plainBack(navigation: BackNav): NativeStackNavigationOptions {
  if (Platform.OS !== "ios" || !navigation.canGoBack()) return {};
  return {
    headerBackVisible: false,
    unstable_headerLeftItems: () => [
      {
        type: "button",
        label: "Back",
        icon: { type: "sfSymbol", name: "chevron.left" },
        onPress: () => navigation.goBack(),
        hidesSharedBackground: true,
      },
    ],
  };
}

/** `tinted` matches the header bar to a screen whose top carries the soft accent wash. */
export function useTabStackOptions({ tinted = false }: { tinted?: boolean } = {}) {
  const { colors } = useTokens();
  return ({ navigation }: { navigation: BackNav }): NativeStackNavigationOptions => ({
    ...headerChrome(tinted ? { ...colors, bg: washTop(colors) } : colors),
    headerLargeTitleEnabled: false,
    contentStyle: { backgroundColor: colors.bg },
    ...plainBack(navigation),
  });
}
