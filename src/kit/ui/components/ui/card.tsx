import * as React from "react";
import { View, type ViewProps } from "react-native";

import { cn } from "../../lib/utils";
import { useTokens } from "@pennyfield/theme";

const lightShadow = {
  shadowColor: "#14120E",
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.04,
  shadowRadius: 2,
} as const;

function Card({ className, style, ...props }: ViewProps) {
  const { isDark, surfaceStyle } = useTokens();
  return (
    <View
      className={cn("overflow-hidden rounded-[18px] bg-surface p-4", className)}
      style={[
        isDark ? null : lightShadow,
        { backgroundColor: surfaceStyle.card },
        surfaceStyle.border ? { borderWidth: 1, borderColor: surfaceStyle.border } : null,
        style,
      ]}
      {...props}
    />
  );
}

export { Card };
