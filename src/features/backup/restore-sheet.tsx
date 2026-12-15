import { Modal, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Button, ListGroup, ListRow, SheetBar } from "@pennyfield/ui";
import type { BackupSummary } from "@/db/repos/backup";

import { backupTimeLabel } from "./format";

type RestoreSheetProps = {
  summary: BackupSummary | null;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Counts from the picked backup, then Restore. Replaces everything on the device. */
export function RestoreSheet({
  summary,
  busy,
  onConfirm,
  onClose,
}: RestoreSheetProps) {
  return (
    <Modal
      visible={summary !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <View className="flex-1 bg-bg">
          <SheetBar
            title="Restore backup"
            left={{ label: "Cancel", onPress: onClose, disabled: busy }}
          />
          {summary ? (
            <View className="gap-6 pt-2">
              <ListGroup
                header={`Backed up ${backupTimeLabel(summary.exportedAt)}`}
                footer="This replaces everything on this device."
              >
                <ListRow
                  label="Transactions"
                  value={String(summary.transactions)}
                />
                <ListRow label="Accounts" value={String(summary.accounts)} />
                <ListRow
                  label="Categories"
                  value={String(summary.categories)}
                />
                <ListRow
                  label="Budgets"
                  value={String(summary.counts.budgets ?? 0)}
                />
                <ListRow
                  label="Recurring"
                  value={String(summary.counts.recurring_rules ?? 0)}
                />
              </ListGroup>
              <View className="px-4">
                <Button size="lg" loading={busy} onPress={onConfirm}>
                  Restore
                </Button>
              </View>
            </View>
          ) : null}
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}
