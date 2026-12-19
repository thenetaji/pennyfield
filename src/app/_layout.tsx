import "../global.css";

import { PortalHost } from "@rn-primitives/portal";
import {
  applyThemePreference,
  setAccent,
  setCategoryMode,
  setSurfaceLook,
  setHapticsEnabled,
  setPalette,
  syncNativeColorScheme,
  useTokens,
} from "@pennyfield/theme";
import { headerChrome, swipeBack, Text, ToastHost } from "@pennyfield/ui";
import { type NativeStackNavigationOptions, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { openDatabaseAsync } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import { Platform, View } from "react-native";
import { ShareIntentProvider } from "expo-share-intent";
import { ShareInbox } from "@/features/investments/share-inbox";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { usePostDueRecurring, useReminderSync, useSetting } from "@/data/hooks";
import { useAutoBackup } from "@/data/hooks/useAutoBackup";
import { LockGate } from "@/features/lock/lock-gate";
import { AmountsPrivacy } from "@/features/privacy/amounts-privacy";
import { DemoSeedGate } from "@/lib/demo-seed-gate";
import { useIconPrefsSync } from "@/lib/icon-prefs-sync";

// expo-sqlite on web opens synchronously with a short busy-wait, so the worker must be live first.
const warmWorker =
  Platform.OS === "web" && typeof window !== "undefined"
    ? openDatabaseAsync(":memory:").then(() => undefined)
    : Promise.resolve();

type ProviderModule = typeof import("@/db/provider");
let loadedProvider: ProviderModule | null = null;
const providerListeners = new Set<() => void>();
void warmWorker
  .then(() => import("@/db/provider"))
  .then((module) => {
    loadedProvider = module;
    providerListeners.forEach((listener) => listener());
  });
const subscribeProvider = (listener: () => void) => {
  providerListeners.add(listener);
  return () => providerListeners.delete(listener);
};

SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 200, fade: true });
// Pennyfield is dark only, in one monochrome palette: white for actions, greys for categories.
applyThemePreference("dark");
setAccent("ivory");
setCategoryMode("mono");
setSurfaceLook("glass");

export const unstable_settings = { anchor: "(tabs)" };

const subscribeNothing = () => () => undefined;

const sheet = (title: string): NativeStackNavigationOptions => ({
  title,
  presentation: "formSheet",
  headerShown: true,
  sheetAllowedDetents: [1],
  sheetGrabberVisible: true,
  sheetCornerRadius: 24,
});

/** Form sheets that draw their own toolbar (useSheetHeader). Set here: hiding the native header later leaves it showing. */
const formSheet = (title: string): NativeStackNavigationOptions => ({
  ...sheet(title),
  headerShown: false,
});

/** Detent sheets stacked over the add/edit sheet; they draw their own header. */
const subSheet = (
  title: string,
  detents: number[],
): NativeStackNavigationOptions => ({
  title,
  presentation: "formSheet",
  headerShown: false,
  sheetAllowedDetents: detents,
  sheetGrabberVisible: true,
  sheetCornerRadius: 24,
});

const push =
  (title: string) =>
  ({ navigation }: { navigation: { canGoBack(): boolean; goBack(): void } }): NativeStackNavigationOptions => ({
    title,
    headerShown: true,
    headerBackButtonDisplayMode: "minimal",
    ...swipeBack(navigation),
  });

function StartupError({ error }: { error: Error }) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <View className="flex-1 items-center justify-center bg-bg px-6">
      <Text variant="callout" tone="secondary" className="text-center">
        {error.message}
      </Text>
    </View>
  );
}

function Database({ children }: { children: ReactNode }) {
  const module = useSyncExternalStore(
    subscribeProvider,
    () => loadedProvider,
    () => null,
  );
  if (!module) return null;
  const { DatabaseProvider } = module;
  return (
    <DatabaseProvider errorFallback={(error) => <StartupError error={error} />}>
      {children}
    </DatabaseProvider>
  );
}

function Navigator() {
  usePostDueRecurring();
  useReminderSync();
  useAutoBackup();
  useIconPrefsSync();
  const { colors } = useTokens();
  const [palette] = useSetting("palette");
  const [theme] = useSetting("theme");
  const [haptics] = useSetting("haptics");
  const [onboardingDone] = useSetting("onboarding_done");

  // The module-scope call can run before UIKit has any windows to override.
  useEffect(() => {
    syncNativeColorScheme(theme);
  }, [theme]);
  useEffect(() => {
    setPalette(palette);
  }, [palette]);
  useEffect(() => {
    setHapticsEnabled(haptics);
  }, [haptics]);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        ...headerChrome(colors),
      }}
    >
      <Stack.Protected guard={!onboardingDone}>
        <Stack.Screen
          name="onboarding"
          options={{
            presentation: "fullScreenModal",
            gestureEnabled: false,
            animation: "fade",
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={onboardingDone}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="transaction/new"
          options={{ ...sheet("New transaction"), headerShown: false }}
        />
        <Stack.Screen
          name="sms/[message]"
          options={{ ...sheet("New transaction"), headerShown: false }}
        />
        <Stack.Screen
          name="transaction/category"
          options={subSheet("Category", [0.6, 1])}
        />
        <Stack.Screen
          name="transaction/date"
          options={subSheet("Date", [0.6])}
        />
        <Stack.Screen
          name="transaction/repeat"
          options={subSheet("Repeat", [0.45])}
        />
        <Stack.Screen
          name="transaction/person"
          options={subSheet("Person", [0.6, 1])}
        />
        <Stack.Screen
          name="transaction/tags"
          options={subSheet("Tags", [0.6, 1])}
        />
        <Stack.Screen
          name="transaction/receipt"
          options={{
            presentation: "fullScreenModal",
            animation: "fade",
            headerShown: false,
            contentStyle: { backgroundColor: "#000000" },
          }}
        />
        <Stack.Screen
          name="guide"
          options={{ presentation: "fullScreenModal", animation: "fade", headerShown: false }}
        />
        <Stack.Screen name="people/index" options={push("People")} />
        <Stack.Screen name="people/[id]/index" options={push("Person")} />
        <Stack.Screen
          name="people/[id]/settle"
          options={{ ...sheet("Settle up"), headerShown: false }}
        />
        <Stack.Screen name="tags/index" options={push("Tags")} />
        <Stack.Screen name="tags/[id]" options={push("Tag")} />
        <Stack.Screen name="tags/group/[id]" options={push("Group")} />
        <Stack.Screen name="business" options={push("Business")} />
        <Stack.Screen name="investments/index" options={push("Investments")} />
        <Stack.Screen name="investments/tax" options={push("Tax by year")} />
        <Stack.Screen name="investments/details" options={push("Details")} />
        <Stack.Screen
          name="investments/new"
          options={formSheet("Add investment")}
        />
        <Stack.Screen
          name="investments/[id]/index"
          options={push("Investment")}
        />
        <Stack.Screen
          name="investments/[id]/schedule"
          options={push("Payment schedule")}
        />
        <Stack.Screen
          name="investments/[id]/edit"
          options={formSheet("Edit investment")}
        />
        <Stack.Screen
          name="investments/[id]/payout"
          options={formSheet("Record payment")}
        />
        <Stack.Screen
          name="transaction/[id]/index"
          options={push("Transaction")}
        />
        <Stack.Screen
          name="transaction/[id]/edit"
          options={{ ...sheet("Edit transaction"), headerShown: false }}
        />
        <Stack.Screen name="category/[id]" options={push("Category")} />
        <Stack.Screen name="categories/[id]" options={formSheet("Category")} />
        <Stack.Screen name="payees" options={push("Payees")} />
        <Stack.Screen name="payee" options={push("Payee")} />
        <Stack.Screen name="insights-more" options={push("More insights")} />
        <Stack.Screen name="explore/map" options={push("Money map")} />
        <Stack.Screen name="explore/what-if" options={push("What if")} />
        <Stack.Screen name="explore/ask" options={push("Ask")} />
        <Stack.Screen
          name="recap/[month]"
          options={{ headerShown: false, presentation: "fullScreenModal" }}
        />
        <Stack.Screen name="budget/new" options={formSheet("New budget")} />
        <Stack.Screen
          name="budget/categories"
          options={subSheet("Categories", [0.6, 1])}
        />
        <Stack.Screen name="budget/[id]/index" options={push("Budget")} />
        <Stack.Screen
          name="budget/[id]/edit"
          options={formSheet("Edit budget")}
        />
        <Stack.Screen name="subscriptions" options={push("Subscriptions")} />
        <Stack.Screen name="recurring/index" options={push("Recurring")} />
        <Stack.Screen name="recurring/[id]" options={formSheet("Edit rule")} />
        <Stack.Screen name="investments/import-preview" options={push("Review bond reports")} />
        <Stack.Screen name="accounts/index" options={push("Accounts")} />
        <Stack.Screen name="accounts/check" options={push("Check balances")} />
        <Stack.Screen name="accounts/new" options={formSheet("New account")} />
        <Stack.Screen name="accounts/[id]/index" options={push("Account")} />
        <Stack.Screen
          name="accounts/[id]/edit"
          options={formSheet("Edit account")}
        />
        <Stack.Screen name="search" options={formSheet("Search")} />
        <Stack.Screen name="insights-range" options={sheet("Custom range")} />
        <Stack.Screen
          name="activity-filters"
          options={{
            ...sheet("Filters"),
            sheetAllowedDetents: [0.6, 1],
            sheetInitialDetentIndex: 0,
            sheetExpandsWhenScrolledToEdge: true,
          }}
        />
        <Stack.Screen name="report/[month]" options={push("Monthly report")} />
        <Stack.Screen
          name="review/[year]"
          options={{
            presentation: "fullScreenModal",
            animation: "fade",
            headerShown: false,
          }}
        />
        <Stack.Screen name="calendar" options={push("Calendar")} />
        <Stack.Screen name="share-image" options={sheet("Share")} />
        <Stack.Screen name="settings" options={{ presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Screen name="dev/gallery" />
    </Stack>
  );
}

export default function RootLayout() {
  const mounted = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => Platform.OS !== "web",
  );
  if (!mounted) return null;
  return (
    <ShareIntentProvider>
    <GestureHandlerRootView className="flex-1 bg-bg">
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <Database>
          <DemoSeedGate>
            <AmountsPrivacy>
              <ShareInbox />
              <Navigator />
            </AmountsPrivacy>
            <LockGate />
          </DemoSeedGate>
        </Database>
        <PortalHost />
        <ToastHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
    </ShareIntentProvider>
  );
}
