import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { File } from "expo-file-system";
import { useShareIntentContext } from "expo-share-intent";
import { reportSheets } from "./pick-xlsx";
import { useBondImportStore } from "./bond-import-store";

/** A shared report is only parsed here. The preview screen asks before changing data. */
export function ShareInbox() {
  const router = useRouter();
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const set = useBondImportStore((s) => s.set);
  const processing = useRef(false);

  useEffect(() => {
    if (!hasShareIntent || processing.current) return;
    const files = shareIntent.files ?? [];
    if (!files.length) {
      set(null, [], "Share an Excel or CSV bond report file.");
      resetShareIntent();
      router.push("/investments/import-preview");
      return;
    }
    processing.current = true;
    void (async () => {
      try {
        const names: string[] = [];
        const books: string[][][][] = [];
        for (const file of files) {
          const name = file.fileName || file.path.split("/").at(-1) || "report.xlsx";
          const bytes = await new File(file.path).bytes();
          books.push(reportSheets(bytes, name));
          names.push(name);
        }
        set(books, names);
      } catch (error) {
        set(null, [], error instanceof Error ? error.message : "Could not read the shared report.");
      } finally {
        resetShareIntent();
        router.push("/investments/import-preview");
        processing.current = false;
      }
    })();
  }, [hasShareIntent, shareIntent, resetShareIntent, router, set]);
  return null;
}
