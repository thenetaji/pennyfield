import { useRouter } from "expo-router";
import * as React from "react";
import { View } from "react-native";
import { monthName, monthShort, parseKey } from "@pennyfield/dates";
import { Card, Pressable, SectionHeader, SegmentedControl, Text } from "@pennyfield/ui";
import { useAccounts, useTodayKey, type PortfolioInsights } from "@/data/hooks";
import { PAYOUT_KIND_LABELS } from "@/lib/investments/tax";
import { InfoTip } from "./info-tip";

export function PayoutList({ rows, fmt, single = false }: {
  rows: PortfolioInsights["payments"];
  fmt: (amount: number) => string;
  single?: boolean;
}) {
  const router = useRouter();
  const accounts = useAccounts({ includeArchived: true });
  const today = useTodayKey();
  const [tab, select] = React.useState<number | null>(null);
  const [all, expand] = React.useState(false);
  const upcoming = rows.filter((r) => !r.payoutId && r.dateKey > today);
  const due = rows.filter((r) => !r.payoutId && r.dateKey <= today);
  const recorded = rows.filter((r) => r.payoutId).reverse();
  const index = tab ?? (upcoming.length ? 0 : due.length ? 1 : 2);
  const selected = [upcoming, due.reverse(), recorded][index] ?? [];
  const months = new Map<string, typeof rows>();
  for (const row of selected) {
    const key = row.dateKey.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(row);
  }
  if (!rows.length) return null;
  return (
    <>
      <SectionHeader title="Payments" titleInfo={<InfoTip term="payments" />}
        actionLabel={months.size > 2 ? all ? "Show less" : "All months" : undefined}
        onAction={() => expand(!all)} />
      <View className="mx-4 gap-3">
        <SegmentedControl values={["Upcoming", due.length ? `Due (${due.length})` : "Due", "Received"]}
          selectedIndex={index} accessibilityLabel="Payment status"
          onChange={(i) => { select(i); expand(false); }} />
        {!selected.length ? <Text tone="secondary" variant="subhead" className="py-3 text-center">
          {["No upcoming payments", "No payments due", "No payments received"][index]}
        </Text> : null}
        {Array.from(months).slice(0, all ? undefined : 2).map(([key, group]) => {
          const { month, year } = parseKey(group[0]!.dateKey);
          return (
            <Card key={key} className="overflow-hidden rounded-[20px] p-0">
              <View className="flex-row justify-between bg-fill px-4 py-2.5">
                <Text variant="footnote" className="font-semibold">{monthName(month)} {year}</Text>
                <Text variant="footnote" numeric className="font-semibold">{fmt(group.reduce((sum, p) => sum + p.amount, 0))}</Text>
              </View>
              {group.map((p, i) => {
                const { day } = parseKey(p.dateKey);
                const account = accounts.find((a) => a.id === p.accountId);
                const status = p.payoutId ? account?.name ?? "Not added to an account"
                  : index === 1 ? undefined
                    : p.accountId && (!account || account.archivedAt) ? "Check account"
                      : account?.name ?? (p.estimate ? "Estimated" : undefined);
                const due = p.dueOn && p.dueOn !== p.dateKey ? parseKey(p.dueOn) : null;
                const moved = due ? `Due ${due.day} ${monthShort(due.month)}, a holiday` : undefined;
                const label = p.saleInterest ? "Sale interest" : PAYOUT_KIND_LABELS[p.kind];
                const subtitle = [single ? undefined : label, status, moved].filter(Boolean).join(" · ");
                const id = p.investmentId;
                return (
                  <Pressable key={p.key} role="button" scale={0.98}
                    className={`min-h-[60px] flex-row items-center gap-3 px-4 py-3 ${i ? "border-t border-border" : ""}`}
                    onPress={() => {
                      if (p.payoutId || index === 1)
                        router.push({ pathname: "/investments/[id]/payout",
                          params: p.payoutId ? { id, payoutId: p.payoutId } : { id, dueDate: p.dateKey, kind: p.kind } });
                      else if (single) router.push({ pathname: "/investments/[id]/schedule", params: { id } });
                      else router.push({ pathname: "/investments/[id]", params: { id } });
                    }}>
                    <Text variant="footnote" tone={index === 1 ? "warning" : "secondary"} numeric>
                      {p.dateKey === today ? "Today" : `${day} ${monthShort(month)}`}
                    </Text>
                    <View className="min-w-0 flex-1 gap-1">
                      <Text variant="callout" className="font-medium" numberOfLines={1}>{single ? label : p.name}</Text>
                      {subtitle ? <Text variant="footnote" tone="secondary" numberOfLines={1}>{subtitle}</Text> : null}
                    </View>
                    <Text variant="callout" numeric tone={p.payoutId && p.kind === "interest" ? "income" : "default"}
                      className="font-semibold">{fmt(p.amount)}</Text>
                  </Pressable>
                );
              })}
            </Card>
          );
        })}
      </View>
    </>
  );
}
