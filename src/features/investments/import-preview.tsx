import * as React from "react";
import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, showToast, Text } from "@pennyfield/ui";
import { formatMoney } from "@pennyfield/money";
import { toDateKey } from "@pennyfield/dates";
import { useDb } from "@/db/context";
import { investmentCurrency, listAllInvestments } from "@/db/repos/investments";
import { parseBondReports, STABLE_PLATFORM, WINT_PLATFORM } from "@/lib/investments/stable-import";
import { prepareBondImport, useStableImport } from "@/data/hooks/useStableImport";
import { useBondImportStore } from "./bond-import-store";
import { InfoTip } from "./info-tip";
import { pickXlsxWorkbooks, reportReadError } from "./pick-xlsx";

export function BondImportPreview() {
  const router = useRouter();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const books = useBondImportStore((s) => s.books);
  const names = useBondImportStore((s) => s.names);
  const error = useBondImportStore((s) => s.error);
  const set = useBondImportStore((s) => s.set);
  const append = useBondImportStore((s) => s.append);
  const importBonds = useStableImport();
  const [busy, setBusy] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const currency = investmentCurrency(db);
  const today = toDateKey(Date.now());
  const existing = listAllInvestments(db);
  const parsed = React.useMemo(() => books ? parseBondReports(books) : [], [books]);
  const { ready, skipped } = prepareBondImport(parsed, existing, "INR");
  const finish = () => {
    set(null);
    if (router.canGoBack()) router.back();
    else router.replace("/investments");
  };
  const addReports = async () => {
    if (adding || busy) return;
    setAdding(true);
    try {
      const picked = await pickXlsxWorkbooks();
      if (!picked) return;
      append(picked.books, picked.names, reportReadError(picked));
    } catch (cause) {
      showToast({ message: cause instanceof Error ? cause.message : "Could not read the reports", haptic: "warning" });
    } finally { setAdding(false); }
  };
  const save = () => {
    if (!books || busy || adding) return;
    setBusy(true);
    try {
      const result = importBonds(books);
      showToast({ message: `${result.create} added, ${result.update} updated` });
      finish();
    } catch (cause) {
      showToast({ message: cause instanceof Error ? cause.message : "Import failed", haptic: "warning" });
    } finally { setBusy(false); }
  };
  return (
    <ScrollView className="flex-1 bg-bg" contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 px-4 py-4" style={{ paddingBottom: insets.bottom }}>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-2">
          <Text variant="headline">{names.length} {names.length === 1 ? "report" : "reports"} selected</Text>
          <InfoTip term="reportImport" />
        </View>
        <Button size="sm" variant="secondary" disabled={busy || adding} onPress={() => void addReports()}>
          {adding ? "Reading…" : "Add reports"}
        </Button>
      </View>
      {error ? <Text tone="warning">{error}</Text> : null}
      {skipped.length ? <Text variant="footnote" tone="secondary">
        Add the Stable investment report or Wint master report to supply the missing purchase details.
      </Text> : !error && names.length > 0 && !ready.length ? <Text tone="warning">
        No bonds found in these reports.
      </Text> : null}
      {currency !== "INR" && ready.length > 0 ? <Text tone="warning">
        These reports use INR. Your Investments currency is {currency}.
      </Text> : null}
      {[STABLE_PLATFORM, WINT_PLATFORM].map((platform) => {
        const group = ready.filter(({ bond }) => bond.platform === platform);
        if (!group.length) return null;
        const added = group.filter((item) => !item.match).length;
        const received = group.reduce((count, item) => count + item.received.length, 0);
        const upcoming = group.reduce((count, item) => count + item.schedule.filter((flow) => flow.dateKey > today).length, 0);
        return <Card key={platform} className="gap-3">
          <View>
            <Text variant="headline">{platform}</Text>
            <Text variant="footnote" tone="secondary">
              {[added ? `${added} new` : "", group.length > added ? `${group.length - added} to update` : "",
                received ? `${received} received` : "", upcoming ? `${upcoming} upcoming` : ""].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {group.map(({ bond, input }) => (
            <View key={bond.isin} className="flex-row items-center justify-between gap-3">
              <Text variant="subhead" className="flex-1" numberOfLines={2}>{input.name}</Text>
              <Text variant="subhead" numeric>{formatMoney(input.amount, "INR")}</Text>
            </View>
          ))}
        </Card>;
      })}
      <Button size="lg" disabled={!ready.length || busy || adding || currency !== "INR"} onPress={save}>
        {ready.length ? `Import ${ready.length} ${ready.length === 1 ? "bond" : "bonds"}` : "Import bonds"}
      </Button>
    </ScrollView>
  );
}
