import { useMemo } from "react";
import { useUniwind } from "uniwind";

import { useAccent, useCategoryMode, usePalette, useSurfaceLook } from "./accent";

import {
  buildColors,
  categoryColors,
  categoryInk,
  monoCategoryColors,
  durations,
  radii,
  shadows,
  spacing,
  springs,
  surfaceStyle,
  typeScale,
  withAlpha,
  type CategoryColorKey,
  type Scheme,
} from "./tokens";

export function useTokens() {
  const { theme } = useUniwind();
  const scheme: Scheme = theme === "dark" ? "dark" : "light";
  const accent = useAccent();
  const palette = usePalette();
  const categoryMode = useCategoryMode();
  const look = useSurfaceLook();
  return useMemo(() => {
    const colors = buildColors(scheme, accent, palette);
    const surface = surfaceStyle(look, colors, scheme);
    const mono = monoCategoryColors(accent, scheme);
    return {
      scheme,
      isDark: scheme === "dark",
      look,
      /** How cards separate from the page; see `surfaceStyle`. */
      surfaceStyle: surface,
      cardBg: surface.card,
      accentKey: accent,
      colors,
      categoryMode,
      category:
        categoryMode === "mono" ? mono : categoryColors[scheme],
      incomeSoft: withAlpha(colors.income, scheme === "dark" ? 0.14 : 0.1),
      ink: categoryMode === "mono" ? mono : categoryInk,
      spacing,
      radii,
      typeScale,
      durations,
      springs,
      shadows,
    };
  }, [scheme, accent, palette, categoryMode, look]);
}

export function useCategoryColor(key: CategoryColorKey): string {
  const { category } = useTokens();
  return category[key];
}
