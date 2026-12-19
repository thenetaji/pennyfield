import type { NativeStackNavigationOptions } from "expo-router";
import { Platform } from "react-native";

import { useTokens, washTop } from "@pennyfield/theme";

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
    headerBackButtonDisplayMode: "minimal",
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.text,
    headerTitleStyle: { color: colors.text },
  };
}

type BackNav = { canGoBack(): boolean; goBack(): void };

/**
 * iOS's own back button (a glass chevron on iOS 26), with swipe-back from anywhere on the screen,
 * not only the left edge. A custom back item would hide the system one, and UIKit then drops the swipe.
 */
export function swipeBack(navigation: BackNav): NativeStackNavigationOptions {
  if (Platform.OS !== "ios" || !navigation.canGoBack()) return {};
  return { fullScreenGestureEnabled: true };
}

/** `tinted` matches the header bar to a screen whose top carries the soft accent wash. */
export function useTabStackOptions({ tinted = false }: { tinted?: boolean } = {}) {
  const { colors } = useTokens();
  return ({ navigation }: { navigation: BackNav }): NativeStackNavigationOptions => ({
    ...headerChrome(tinted ? { ...colors, bg: washTop(colors) } : colors),
    headerLargeTitleEnabled: false,
    contentStyle: { backgroundColor: colors.bg },
    ...swipeBack(navigation),
  });
}
