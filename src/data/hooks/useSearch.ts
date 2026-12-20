import {
  search,
  type SearchFilter,
  type TransactionListItem,
} from "@/db/repos/transactions";
import { useLiveData } from "@/data/use-live-data";

/** Title/memo/amount/tag/person search across all time, narrowed by an optional filter; at most 200 rows, newest first. With a filter the text may be empty. */
export function useSearchTransactions(
  query: string,
  filter?: SearchFilter,
): TransactionListItem[] {
  const text = query.trim();
  const key = `${text}\u0000${filter ? JSON.stringify(filter) : ""}`;
  return useLiveData(
    [
      "transactions",
      "transaction_splits",
      "accounts",
      "categories",
      "tags",
      "transaction_tags",
      "people",
      "attachments",
    ],
    key,
    (db) => search(db, text, filter),
  );
}
