import { notifyChange as notify, registerTables } from "@pennyfield/data";

export type TableName =
  | "accounts"
  | "categories"
  | "transactions"
  | "transaction_splits"
  | "transaction_tags"
  | "tags"
  | "tag_groups"
  | "people"
  | "attachments"
  | "recurring_rules"
  | "budgets"
  | "budget_categories"
  | "title_memory"
  | "fx_rates"
  | "investments"
  | "investment_payouts"
  | "investment_schedule"
  | "settings";

export const ALL_TABLES: readonly TableName[] = [
  "accounts",
  "categories",
  "transactions",
  "transaction_splits",
  "transaction_tags",
  "tags",
  "tag_groups",
  "people",
  "attachments",
  "recurring_rules",
  "budgets",
  "budget_categories",
  "title_memory",
  "fx_rates",
  "investments",
  "investment_payouts",
  "investment_schedule",
  "settings",
];

registerTables(ALL_TABLES);

export { subscribeToChanges, versionOf } from "@pennyfield/data";

/** Marks Finance tables as changed (all of them when omitted); see `notifyChange` in @pennyfield/data. */
export function notifyChange(tables: readonly TableName[] = ALL_TABLES): void {
  notify(tables);
}
