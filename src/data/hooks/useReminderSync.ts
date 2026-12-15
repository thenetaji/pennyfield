import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { AppState, Platform } from "react-native";
import { useDb } from "@/db/context";
import { rescheduleAll, setRemindersActive } from "@/lib/reminders";

/**
 * Mount once near the app root. Plans local notifications now and whenever the app returns to the
 * foreground, and enables the automatic re-plan that actions run after relevant writes.
 */
export function useReminderSync(): void {
  const db = useDb();
  const router = useRouter();
  const lastOpened = useRef<string | null>(null);
  useEffect(() => {
    setRemindersActive(true);
    const run = () => void rescheduleAll(db).catch(() => undefined);
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    let disposed = false;
    let responseSubscription: { remove(): void } | undefined;
    if (Platform.OS !== "web") {
      // Lazy loading keeps web and builds without notifications usable.
      void import("expo-notifications").then((notifications) => {
        const open = (response: import("expo-notifications").NotificationResponse | null) => {
          if (response?.notification.request.content.data?.kind === "balance_check") {
            const key = `${response.notification.request.identifier}:${response.notification.date}`;
            if (lastOpened.current === key) return;
            lastOpened.current = key;
            router.push("/accounts/check");
            void notifications.clearLastNotificationResponseAsync().catch(() => undefined);
          }
        };
        if (disposed) return;
        responseSubscription = notifications.addNotificationResponseReceivedListener(open);
        void notifications.getLastNotificationResponseAsync().then((response) => {
          if (!disposed) open(response);
        }).catch(() => undefined);
      }).catch(() => undefined);
    }
    return () => {
      disposed = true;
      responseSubscription?.remove();
      subscription.remove();
      setRemindersActive(false);
    };
  }, [db, router]);
}
