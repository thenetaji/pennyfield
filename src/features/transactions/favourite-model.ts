import type { AddFavourite } from "@/db/repos/settings";

type FavouriteEntry = AddFavourite & { occurredAt: number; isSplit?: boolean };

export const favouriteKey = (entry: AddFavourite): string => JSON.stringify([
  entry.kind,
  entry.title.trim().toLocaleLowerCase().replace(/\s+/g, " "),
  entry.amount,
  entry.currency,
  entry.accountId,
  entry.categoryId,
]);

/** Repeated complete entries, with different currencies and accounts kept separate. */
export function suggestedFavourites(
  entries: readonly FavouriteEntry[],
  pinned: readonly AddFavourite[],
  hidden: readonly string[],
): AddFavourite[] {
  const excluded = new Set([...hidden, ...pinned.map(favouriteKey)]);
  const groups = new Map<string, { favourite: AddFavourite; count: number; latest: number }>();
  for (const entry of entries) {
    if (!entry.title.trim() || entry.isSplit || entry.amount <= 0) continue;
    const key = favouriteKey(entry);
    if (excluded.has(key)) continue;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      if (entry.occurredAt > existing.latest) {
        existing.latest = entry.occurredAt;
        existing.favourite.title = entry.title.trim();
      }
    } else {
      const { title, amount, currency, kind, categoryId, accountId } = entry;
      groups.set(key, {
        favourite: { title: title.trim(), amount, currency, kind, categoryId, accountId },
        count: 1,
        latest: entry.occurredAt,
      });
    }
  }
  return [...groups.values()]
    .filter((entry) => entry.count >= 3)
    .sort((a, b) => b.count - a.count || b.latest - a.latest)
    .slice(0, 8)
    .map((entry) => entry.favourite);
}
