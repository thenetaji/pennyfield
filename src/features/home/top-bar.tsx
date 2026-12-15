import { useRouter } from "expo-router";
import * as React from "react";
import { AppState, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SymbolIcon, Pressable, Text } from "@pennyfield/ui";
import { glassControl, useTokens } from "@pennyfield/theme";

import { greetingFor } from "./curve";
import { useAmountsHidden } from "@/features/privacy/use-amounts-hidden";

/** Time-aware greeting; recomputed whenever the app returns to the foreground. */
function useGreeting(): string {
  const [greeting, setGreeting] = React.useState(() =>
    greetingFor(new Date().getHours()),
  );
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setGreeting(greetingFor(new Date().getHours()));
    });
    return () => sub.remove();
  }, []);
  return greeting;
}

function CircleButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: string;
  onPress: () => void;
}) {
  const { colors, isDark } = useTokens();
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      hitSlop={6}
      haptic="light"
      scale={0.92}
      onPress={onPress}
      className="h-[34px] w-[34px] items-center justify-center rounded-full"
      style={{
        borderWidth: StyleSheet.hairlineWidth * 2,
        ...glassControl(isDark),
      }}
    >
      <SymbolIcon
        name={icon}
        size={17}
        color={colors.text}
        weight="medium"
      />
    </Pressable>
  );
}

/** Greeting on the left; hide-amounts eye, Customize Home and settings circles on the right. */
function HomeTopBar() {
  const router = useRouter();
  const greeting = useGreeting();
  const [hidden, setHidden] = useAmountsHidden();
  return (
    // No fill of its own: Home's glow runs behind it, so the light fades in one piece from the top.
    <SafeAreaView edges={["top"]}>
      <View className="h-11 flex-row items-center justify-between px-4">
        <Text
          variant="subhead"
          accessibilityRole="header"
          className="font-semibold"
        >
          {greeting}
        </Text>
        <View className="flex-row items-center gap-2">
          <CircleButton
            label={hidden ? "Show amounts" : "Hide amounts"}
            icon={hidden ? "eye-off" : "eye"}
            onPress={() => setHidden(!hidden)}
          />
          <CircleButton
            label="Customize Home"
            icon="square.grid.2x2"
            onPress={() => router.push("/settings/home")}
          />
          <CircleButton
            label="Settings"
            icon="gearshape"
            onPress={() => router.push("/settings")}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

export { HomeTopBar };
