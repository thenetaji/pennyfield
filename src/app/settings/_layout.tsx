import { Stack } from "expo-router";

import { headerChrome, swipeBack } from "@pennyfield/ui";
import { useTokens } from "@pennyfield/theme";

/** Deep links into Settings (e.g. Manage from the category picker) keep the Settings list beneath, so Back and Done work. */
export const unstable_settings = { initialRouteName: "index" };

export default function SettingsLayout() {
  const { colors } = useTokens();
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        headerBackButtonDisplayMode: "minimal",
        ...headerChrome(colors),
        contentStyle: { backgroundColor: colors.bg },
        ...swipeBack(navigation),
      })}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: "Settings" }} />
      <Stack.Screen name="group/[id]" options={{ title: "Settings" }} />
      <Stack.Screen name="more" options={{ title: "More" }} />
      <Stack.Screen name="appearance" options={{ title: "Icons" }} />
      <Stack.Screen name="home" options={{ title: "Home" }} />
      <Stack.Screen name="currency" options={{ title: "Display currency" }} />
      <Stack.Screen name="lock" options={{ title: "Face ID" }} />
      <Stack.Screen name="privacy" options={{ title: "Privacy" }} />
      <Stack.Screen name="reminders" options={{ title: "Reminders" }} />
      <Stack.Screen name="sms" options={{ title: "Add from bank SMS" }} />
      <Stack.Screen name="top-up" options={{ title: "Auto top-up" }} />
      <Stack.Screen name="backup" options={{ title: "Backup" }} />
      <Stack.Screen name="categories/index" options={{ title: "Categories" }} />
      <Stack.Screen name="transfer" options={{ title: "Spreadsheet (CSV)" }} />
      <Stack.Screen name="import-preview" options={{ title: "Preview" }} />
      <Stack.Screen name="about" options={{ title: "About" }} />
    </Stack>
  );
}
