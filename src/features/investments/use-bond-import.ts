import { useRouter } from "expo-router";
import { showToast } from "@pennyfield/ui";
import { useBondImportStore } from "./bond-import-store";
import { pickXlsxWorkbooks } from "./pick-xlsx";

/** Pick reports, then let the person review every bond before changing the ledger. */
export function useBondImport(_currency: string): () => Promise<void> {
  const router = useRouter();
  const set = useBondImportStore((s) => s.set);
  return async () => {
    try {
      const books = await pickXlsxWorkbooks();
      if (!books) return;
      set(books);
      router.push("/investments/import-preview");
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : "Could not read the reports", haptic: "warning" });
    }
  };
}
