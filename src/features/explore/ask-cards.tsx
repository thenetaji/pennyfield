import * as React from "react";
import { Alert, View } from "react-native";

import { useTokens } from "@pennyfield/theme";
import { Pressable, showToast, SymbolIcon, Text } from "@pennyfield/ui";

import { useApplyProposal } from "@/data/hooks/useAskActions";
import type { Proposal, ProposalItem } from "@/lib/ask/actions";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const KIND_WORD = { expense: "Spent", income: "Income", lent: "Lent", borrowed: "Borrowed" } as const;

const PAYOUT_WORD: Record<string, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Semi-annually",
  yearly: "Annually",
  cumulative: "Cumulative",
  at_maturity: "At maturity",
};

function describe(p: Proposal): { icon: string; title: string; lines: string[]; danger?: boolean } {
  switch (p.type) {
    case "add":
      return {
        icon: p.kind === "income" ? "arrow.down.circle" : "plus.circle",
        title: `${KIND_WORD[p.kind]} ${rupees(p.amount)}${p.title ? ` · ${p.title}` : ""}`,
        lines: [
          [p.date, p.category, p.account, p.person].filter(Boolean).join(" · "),
          p.note ?? "",
        ].filter(Boolean),
      };
    case "edit":
      return {
        icon: "pencil.circle",
        title: "Change entry",
        lines: [
          p.was ? `Was: ${p.was}` : "",
          `Now: ${[
            p.amount !== undefined ? rupees(p.amount) : "",
            p.title,
            p.category,
            p.account,
            p.date,
            p.note,
          ]
            .filter(Boolean)
            .join(" · ")}`,
        ].filter(Boolean),
      };
    case "delete":
      return { icon: "trash.circle", title: "Delete entry", lines: [p.was ?? p.id], danger: true };
    case "investment":
      return {
        icon: "chart.line.uptrend.xyaxis.circle",
        title: `${p.name} · ${rupees(p.amount)}`,
        lines: [
          [p.investmentType.toUpperCase(), p.rate !== undefined ? `${p.rate}%` : "", PAYOUT_WORD[p.payout] ?? p.payout.replace("_", " ")]
            .filter(Boolean)
            .join(" · "),
          `Purchased ${p.buyDate}${p.maturityDate ? ` · Matures ${p.maturityDate}` : ""}${p.platform ? ` · ${p.platform}` : ""}`,
        ],
      };
  }
}

/** Cards for what Ask suggested; each saves on its own tap, deletes ask once more. */
export function ProposalCards({
  items,
  onChange,
}: {
  items: ProposalItem[];
  onChange: (next: ProposalItem[]) => void;
}) {
  const { colors } = useTokens();
  const apply = useApplyProposal();
  const undos = React.useRef(new Map<number, () => void>());
  // Undo only lives until the screen closes; the ref holds the functions, this the buttons.
  const [undoable, setUndoable] = React.useState<ReadonlySet<number>>(new Set());

  const set = (i: number, patch: Partial<ProposalItem>) =>
    onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  const save = (indexes: number[]) => {
    const next = [...items];
    let saved = 0;
    for (const i of indexes) {
      const r = apply(next[i]!.proposal);
      if (r.ok) {
        saved++;
        if (r.undo) undos.current.set(i, r.undo);
        next[i] = { ...next[i]!, state: "saved", doneId: r.id, error: undefined };
      } else next[i] = { ...next[i]!, state: "failed", error: r.error };
    }
    onChange(next);
    setUndoable(new Set(undos.current.keys()));
    if (saved > 1) showToast({ message: `${saved} saved` });
  };

  const confirmSave = (indexes: number[]) => {
    const deletes = indexes.filter((i) => items[i]!.proposal.type === "delete").length;
    if (deletes === 0) return save(indexes);
    Alert.alert(
      deletes === 1 ? "Delete this entry?" : `Delete ${deletes} entries?`,
      "You can undo right after.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => save(indexes) },
      ],
    );
  };

  const undo = (i: number) => {
    undos.current.get(i)?.();
    undos.current.delete(i);
    setUndoable(new Set(undos.current.keys()));
    set(i, { state: "pending", doneId: undefined });
  };

  const pending = items.map((it, i) => (it.state === "pending" ? i : -1)).filter((i) => i >= 0);

  return (
    <View className="gap-2">
      {items.map((it, i) => {
        const d = describe(it.proposal);
        const tint = d.danger ? colors.expense : colors.accent;
        return (
          <View
            key={i}
            className="gap-2.5 rounded-2xl px-3.5 py-3"
            style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, opacity: it.state === "skipped" ? 0.45 : 1 }}
          >
            <View className="flex-row items-start gap-2.5">
              <SymbolIcon name={d.icon} size={20} color={it.state === "saved" ? colors.income : tint} />
              <View className="flex-1">
                <Text variant="callout" className="font-semibold">
                  {d.title}
                </Text>
                {d.lines.map((l) => (
                  <Text key={l} variant="footnote" tone="secondary">
                    {l}
                  </Text>
                ))}
                {it.error ? (
                  <Text variant="footnote" tone="warning">
                    {it.error}
                  </Text>
                ) : null}
              </View>
            </View>
            {it.state === "pending" || it.state === "failed" ? (
              <View className="flex-row gap-2">
                <CardButton label={d.danger ? "Delete" : "Save"} filled color={tint} onPress={() => confirmSave([i])} />
                <CardButton label="Skip" onPress={() => set(i, { state: "skipped" })} />
              </View>
            ) : it.state === "saved" ? (
              <View className="flex-row items-center justify-between">
                <Text variant="footnote" tone="income" className="font-semibold">
                  {d.danger ? "Deleted" : "Saved"}
                </Text>
                {undoable.has(i) ? <CardButton label="Undo" onPress={() => undo(i)} /> : null}
              </View>
            ) : (
              <Pressable role="button" onPress={() => set(i, { state: "pending" })}>
                <Text variant="footnote" tone="secondary">
                  Skipped · tap to bring back
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {pending.length > 1 ? (
        <CardButton label={`Save all ${pending.length}`} filled color={colors.accent} onPress={() => confirmSave(pending)} />
      ) : null}
    </View>
  );
}

function CardButton({
  label,
  filled,
  color,
  onPress,
}: {
  label: string;
  filled?: boolean;
  color?: string;
  onPress: () => void;
}) {
  const { colors } = useTokens();
  return (
    <Pressable
      role="button"
      scale={0.96}
      onPress={onPress}
      className="h-9 items-center justify-center rounded-full px-4"
      style={{ backgroundColor: filled ? color : colors.fill }}
    >
      <Text variant="footnote" className="font-semibold" style={{ color: filled ? colors.bg : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
