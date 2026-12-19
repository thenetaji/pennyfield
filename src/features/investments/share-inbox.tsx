import { useEffect, useRef } from "react";
import { useRootNavigationState, useRouter } from "expo-router";
import { Directory, File } from "expo-file-system";
import { AppState, Platform } from "react-native";
import { useShareIntentContext } from "expo-share-intent";
import ExpoShareIntentModule from "expo-share-intent/build/ExpoShareIntentModule";
import { readReportFiles, reportReadError } from "./pick-xlsx";
import { useBondImportStore } from "./bond-import-store";

const shareModule = ExpoShareIntentModule as (typeof ExpoShareIntentModule & {
  getBondReportInbox?: () => string | null;
});

export function ShareInbox() {
  const router = useRouter();
  const ready = !!useRootNavigationState()?.key;
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const append = useBondImportStore((s) => s.append);
  const readingInbox = useRef(false);
  const readingIntent = useRef(false);

  useEffect(() => {
    if (!ready || Platform.OS !== "ios") return;
    const read = async () => {
      if (readingInbox.current) return;
      readingInbox.current = true;
      try {
        const path = shareModule?.getBondReportInbox?.();
        const inbox = path ? new Directory(path) : null;
        const batches = inbox?.exists
          ? inbox.list().filter((item): item is Directory => item instanceof Directory && !item.name.startsWith("."))
          : [];
        if (!batches.length) {
          // Check for a report queued before the app was updated.
          void shareModule?.getShareIntent("cadence://dataUrl=cadenceShareKey#file");
          return;
        }
        const files = batches.flatMap((batch) => batch.list().flatMap((item) =>
          item instanceof Directory ? item.list().flatMap((file) =>
            file instanceof File ? [{ name: file.name, uri: file.uri }] : [],
          ) : [],
        ));
        const picked = await readReportFiles(files);
        append(picked.books, picked.names, reportReadError(picked));
        for (const batch of batches) batch.delete();
        router.navigate("/investments/import-preview");
      } catch {
        append([], [], "Couldn’t open the shared reports. You can try again from Files.");
        router.navigate("/investments/import-preview");
      } finally {
        readingInbox.current = false;
      }
    };
    const timer = setTimeout(() => void read(), 0);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void read();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [append, ready, router]);

  useEffect(() => {
    if (!ready || !hasShareIntent || readingIntent.current) return;
    readingIntent.current = true;
    void (async () => {
      try {
        const picked = await readReportFiles((shareIntent.files ?? []).map((file) => ({
          name: file.fileName || file.path.split("/").at(-1) || "Report.xlsx",
          uri: file.path,
        })));
        append(picked.books, picked.names, reportReadError(picked) ??
          (picked.books.length ? null : "Share an Excel or CSV bond report."));
      } finally {
        resetShareIntent();
        readingIntent.current = false;
        router.navigate("/investments/import-preview");
      }
    })();
  }, [append, hasShareIntent, ready, resetShareIntent, router, shareIntent]);
  return null;
}
