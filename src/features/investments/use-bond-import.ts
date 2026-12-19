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
      const picked = await pickXlsxWorkbooks();
      if (!picked) return;
      const failure = picked.failed.length
        ? picked.failed.map((f) => `${f.name}: ${f.message}`).join(" ")
        : null;
      if (!picked.books.length && failure) throw new Error(failure);
      set(picked.books, picked.names, failure);
      router.push("/investments/import-preview");
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : "Could not read the reports", haptic: "warning" });
    }
  };
}
