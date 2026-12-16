import { Alert, ScrollView } from "react-native";

import { formatMoney } from "@pennyfield/money";
import { addDays } from "@pennyfield/dates";
import { Pressable, showToast, Text } from "@pennyfield/ui";
import { AppIcon } from "@pennyfield/icons";
import { useTokens } from "@pennyfield/theme";
import { useAccounts, useCategories, usePeriodTransactions, useSetting, useTodayKey } from "@/data/hooks";
import type { AddFavourite } from "@/db/repos/settings";
import { favouriteKey, suggestedFavourites } from "@/features/transactions/favourite-model";

type Props = {
  kind?: "expense" | "income";
  onSelect: (favourite: AddFavourite) => void;
};

export function AddFavourites({ kind, onSelect }: Props) {
  const [pinned, setPinned] = useSetting("add_favourites");
  const [hidden, setHidden] = useSetting("add_favourites_hidden");
  const accounts = useAccounts();
  const categories = useCategories();
  const today = useTodayKey();
  const entries = usePeriodTransactions({ from: addDays(today, -89), to: today, kinds: ["expense", "income"] });
  const { colors } = useTokens();
  const suggestions = suggestedFavourites(entries.filter((entry) => entry.kind === "expense" || entry.kind === "income").map((entry) => ({
    title: entry.title,
    amount: entry.amount,
    currency: entry.currency,
    kind: entry.kind as "expense" | "income",
    categoryId: entry.categoryId,
    accountId: entry.accountId,
    occurredAt: entry.occurredAt,
    isSplit: entry.isSplit,
  })), pinned, hidden);
  const available = (entry: AddFavourite) =>
    (!kind || entry.kind === kind) &&
    accounts.some((account) => account.currency === entry.currency && (!entry.accountId || entry.accountId === account.id)) &&
    (!entry.categoryId || categories.some((category) => category.id === entry.categoryId && category.kind === entry.kind && !category.archivedAt));
  const rows = [...pinned.map((entry) => ({ entry, pinned: true })), ...suggestions.map((entry) => ({ entry, pinned: false }))].filter(({ entry }) => available(entry));
  if (rows.length === 0) return null;

  const remove = (entry: AddFavourite, isPinned: boolean) => {
    Alert.alert(entry.title, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: isPinned ? "Remove favourite" : "Don’t suggest this",
        onPress: () => {
          const key = favouriteKey(entry);
          if (isPinned) setPinned(pinned.filter((item) => favouriteKey(item) !== key));
          setHidden([...new Set([...hidden, key])]);
          showToast({ message: isPinned ? "Favourite removed" : "Suggestion hidden" });
        },
      },
    ]);
  };

  return (
      <ScrollView horizontal accessibilityLabel="Favourite transactions" style={{ height: 52, flexGrow: 0, flexShrink: 0 }} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="items-center gap-2 px-4 py-1">
        {rows.map(({ entry, pinned: isPinned }) => (
          <Pressable key={favouriteKey(entry)} role="button" className="min-h-11 flex-row items-center gap-2 rounded-full bg-fill px-3 py-2" haptic="light"
            accessibilityLabel={`${entry.title}, ${formatMoney(entry.amount, entry.currency)}, ${isPinned ? "favourite" : "suggested"}`}
            accessibilityHint="Tap to fill the transaction. Hold to remove."
            onPress={() => {
              const account = accounts.find((item) => item.currency === entry.currency && (!entry.accountId || item.id === entry.accountId));
              if (account) onSelect({ ...entry, accountId: account.id });
            }}
            onLongPress={() => remove(entry, isPinned)}>
            <AppIcon name={isPinned ? "pin.fill" : "clock.arrow.circlepath"} size={12} color={colors.textSecondary} />
            <Text variant="callout" numberOfLines={1}>{entry.title}</Text>
            <Text variant="callout" tone="secondary" numeric>{formatMoney(entry.amount, entry.currency, { sign: "none" })}</Text>
          </Pressable>
        ))}
      </ScrollView>
  );
}
