import { Alert } from "react-native";

import { showToast } from "@pennyfield/ui";
import type { Actions } from "@/data/actions";
import type { TransactionListItem } from "@/data/hooks";
import { categories, tags } from "@/db/schema";
import {
  countSameName,
  sameNameChange,
  type NamedEntry,
  type SameNameChange,
} from "@/db/repos/sameName";
import { getTransaction } from "@/db/repos/transactionQueries";
import type { Db } from "@/db/types";

const entryOf = (item: TransactionListItem): NamedEntry => ({
  id: item.id,
  kind: item.kind,
  title: item.title,
  categoryId: item.isSplit ? null : item.categoryId,
  categoryName: item.category?.name,
  tagIds: item.tags.map((tag) => tag.id),
});

function describe(db: Db, change: SameNameChange): string {
  const tagName = new Map(db.select().from(tags).all().map((t) => [t.id, t.name]));
  const category = change.category
    ? db.select().from(categories).all().find((c) => c.id === change.category?.to)
    : null;
  return [
    change.title ? `Name: ${change.title}` : null,
    category ? `Category: ${category.name}` : null,
    change.addTags.length ? `Add ${change.addTags.map((id) => `#${tagName.get(id)}`).join(" ")}` : null,
    change.removeTags.length ? `Remove ${change.removeTags.map((id) => `#${tagName.get(id)}`).join(" ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** After an edit, offers the same name, category or tag change for every other entry with that name. */
export function offerSameName(db: Db, actions: Actions, before: TransactionListItem, delay = 0): void {
  const after = getTransaction(db, before.id);
  const change = after ? sameNameChange(entryOf(before), entryOf(after)) : null;
  if (!change) return;
  const count = countSameName(db, change);
  if (count === 0) {
    if (change.title) actions.sameName.remember(change.oldTitle, change.title);
    return;
  }
  const ask = () =>
    Alert.alert(
      count === 1 ? `Change the other “${change.oldTitle}” too?` : `Change the other ${count} “${change.oldTitle}” too?`,
      describe(db, change),
      [
        { text: "Only this one", style: "cancel" },
        {
          text: `Change ${count}`,
          onPress: () => {
            const undo = actions.sameName.apply(change);
            showToast({
              message: `${undo.rows.length} changed`,
              actionLabel: "Undo",
              onAction: () => actions.sameName.undo(undo),
            });
          },
        },
      ],
    );
  // iOS drops an alert shown while a sheet is closing.
  if (delay > 0) setTimeout(ask, delay);
  else ask();
}
