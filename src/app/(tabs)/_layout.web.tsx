import { Tabs } from "expo-router";
import { StyleSheet } from "react-native";

import { AppIcon } from "@pennyfield/icons";
import { useTokens } from "@pennyfield/theme";

const tabs = [
  { name: "(home)", title: "Home", symbol: "home" },
  { name: "activity", title: "Activity", symbol: "activity" },
  { name: "insights", title: "Insights", symbol: "insights" },
  { name: "advanced", title: "Advanced", symbol: "grid" },
] as const;

export default function TabsLayout() {
  const { colors } = useTokens();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.separator,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused }) => (
              <AppIcon
                name={tab.symbol}
                size={24}
                color={focused ? colors.accent : colors.textTertiary}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
