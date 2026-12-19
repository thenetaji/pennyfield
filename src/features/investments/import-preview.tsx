import * as React from "react";
import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, showToast, Text } from "@pennyfield/ui";
import { formatMoney, minorDigits } from "@pennyfield/money";
import { useDb } from "@/db/context";
import { investmentCurrency, listAllInvestments } from "@/db/repos/investments";
import { parseBondReports, toInvestmentPlan } from "@/lib/investments/stable-import";
import { useStableImport } from "@/data/hooks/useStableImport";
import { useBondImportStore } from "./bond-import-store";
import { pickXlsxWorkbooks } from "./pick-xlsx";

export function BondImportPreview() {
  const router = useRouter();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const books = useBondImportStore((s) => s.books);
  const names = useBondImportStore((s) => s.names);
  const error = useBondImportStore((s) => s.error);
  const set = useBondImportStore((s) => s.set);
  const importBonds = useStableImport();
  const [busy, setBusy] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const currency = investmentCurrency(db);
  const digits = minorDigits(currency);
  const existing = listAllInvestments(db);
  const parsed = React.useMemo(() => books ? parseBondReports(books) : [], [books]);
  const plans = parsed.map((bond) => ({ bond, plan: toInvestmentPlan(bond, { digits }) }));
  const valid = plans.filter((item) => !("skipped" in item.plan));
  const skipped = plans.length - valid.length;
  const finish = () => { set(null); router.back(); };
  const addReports = async () => {
    if (adding || busy) return;
    setAdding(true);
    try {
      const picked = await pickXlsxWorkbooks();
      if (!picked) return;
      const failure = picked.failed.length
        ? picked.failed.map((f) => `${f.name}: ${f.message}`).join(" ")
        : null;
      if (!picked.books.length && failure) {
        showToast({ message: failure, haptic: "warning" });
        return;
      }
      set([...(books ?? []), ...picked.books], [...names, ...picked.names], failure);
    } catch (cause) {
      showToast({ message: cause instanceof Error ? cause.message : "Could not read the reports", haptic: "warning" });
    } finally { setAdding(false); }
  };
  const save = () => {
    if (!books || busy) return;
    setBusy(true);
    try {
      const result = importBonds(books);
      set(null);
      showToast({ message: `${result.create} added, ${result.update} updated${result.skipped.length ? `, ${result.skipped.length} skipped` : ""}` });
      router.back();
    } catch (cause) {
      showToast({ message: cause instanceof Error ? cause.message : "Import failed", haptic: "warning" });
    } finally { setBusy(false); }
  };
  return (
    <ScrollView className="flex-1 bg-bg" contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 px-4 py-4" style={{ paddingBottom: insets.bottom }}>
      <Text variant="title2">Review bond reports</Text>
      {names.length ? <Text variant="footnote" tone="secondary">{names.join(", ")}</Text> : null}
      {error ? <Text tone="warning">{error}</Text> : null}
      {!error && books && !valid.length ? <Text tone="warning">
        No complete bond purchases found yet. Tap Add reports to pick the investment or cashflow report as well — Stable Bonds has no single consolidated file. A Wint Wealth master report works on its own.
      </Text> : null}
      {valid.length ? <Text variant="subhead" tone="secondary">
        {valid.length} bond{valid.length === 1 ? "" : "s"} ready to import{skipped ? ` · ${skipped} incomplete` : ""}. Review before adding.
      </Text> : null}
      {valid.map(({ bond, plan }) => {
        if ("skipped" in plan) return null;
        const match = existing.find((row) => row.platform === bond.platform && row.reference.toUpperCase() === bond.isin.toUpperCase());
        return <Card key={`${bond.platform}:${bond.isin}`} className="gap-1">
          <View className="flex-row justify-between gap-3">
            <Text variant="headline" className="flex-1" numberOfLines={2}>{bond.name}</Text>
            <Text variant="footnote" tone="secondary">{match ? "Update" : "Add"}</Text>
          </View>
          <Text variant="footnote" tone="secondary">{bond.platform} · {bond.isin}</Text>
          <Text variant="callout" numeric>{formatMoney(plan.input.amount, currency)}</Text>
          <Text variant="footnote" tone="secondary">
            Bought {plan.input.buyDate} · {plan.input.maturityDate ? `Matures ${plan.input.maturityDate}` : "Maturity unknown"} · {plan.schedule.length} scheduled payouts
          </Text>
        </Card>;
      })}
      <Button size="lg" disabled={!valid.length || busy} onPress={save}>Import {valid.length} bond{valid.length === 1 ? "" : "s"}</Button>
      <Button size="lg" variant="secondary" disabled={busy || adding} onPress={() => void addReports()}>
        {adding ? "Reading reports…" : "Add reports"}
      </Button>
      <Button size="lg" variant="secondary" onPress={finish}>Cancel</Button>
    </ScrollView>
  );
}
