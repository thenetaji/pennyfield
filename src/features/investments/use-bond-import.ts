import { Alert } from "react-native";

import { formatMoney } from "@pennyfield/money";
import { showToast } from "@pennyfield/ui";
import { haptic } from "@pennyfield/theme";

import { useRemoveCopies, useStableImport } from "@/data/hooks/useStableImport";
import { useMoneyContext } from "@/features/transactions/use-money-context";

import { pickXlsxWorkbooks } from "./pick-xlsx";

/** Picks Stable Bonds or Wint Wealth reports, imports them, and offers to drop hand-added copies. */
export function useBondImport(currency: string): () => Promise<void> {
  const importStable = useStableImport();
  const removeCopies = useRemoveCopies();
  const money = useMoneyContext();
  const fmt = (minor: number) =>
    formatMoney(minor, currency, { locale: money.locale, sign: "none", decimals: 0 });
  return async () => {
    try {
      const books = await pickXlsxWorkbooks();
      if (!books) return;
      const result = importStable(books);
      const done = result.create + result.update;
      if (done === 0) {
        showToast({ message: "No bonds found. Pick the Stable Bonds reports or the Wint Wealth master report.", haptic: "warning" });
        return;
      }
      haptic("success");
      const parts = [
        result.create ? `${result.create} added` : "",
        result.update ? `${result.update} updated` : "",
      ].filter(Boolean);
      if (result.noMaturity > 0) parts.push(`${result.noMaturity} without a maturity date: also pick the Holdings and Upcoming Cashflow reports`);
      showToast({ message: parts.join(", "), haptic: false });
      if (result.copies.length > 0) {
        const names = result.copies.map((c) => `${c.name} ${fmt(c.amount)}`).join("\n");
        Alert.alert(
          "Remove hand-added copies?",
          `These look like the bonds you just imported:\n\n${names}\n\nThe imported ones keep the account the money came from.`,
          [
            { text: "Keep", style: "cancel" },
            { text: "Remove", style: "destructive", onPress: () => removeCopies(result.copies.map((c) => c.id)) },
          ],
        );
      }
    } catch {
      showToast({ message: "Could not read those files", haptic: "warning" });
    }
  };
}
