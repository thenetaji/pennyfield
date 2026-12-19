import * as React from "react";
import { ScrollView, View } from "react-native";

import { Chip, OptionPicker, Pressable, Text } from "@pennyfield/ui";
import type { BreakdownBy, SavedView } from "@/lib/insights";
import { haptic } from "@pennyfield/theme";

import { breakdownLabel, type NamedGroup } from "./breakdown-model";
import { crumbs } from "./drill-model";

type ViewsRowProps = {
  views: readonly SavedView[];
  /** The saved view the screen shows right now, if any. */
  currentId: string | null;
  onApply: (view: SavedView) => void;
  onSave: () => void;
  onRemove: (id: string) => void;
};

/** Saved views as chips, then Save view (or Remove view when one is showing). */
function ViewsRow({
  views,
  currentId,
  onApply,
  onSave,
  onRemove,
}: ViewsRowProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="self-stretch"
      contentContainerClassName="gap-2 px-3 pb-3"
      accessibilityLabel="Saved views"
    >
      {views.map((view) => (
        <Chip
          key={view.id}
          label={view.name}
          selected={view.id === currentId}
          onPress={() => onApply(view)}
        />
      ))}
      {currentId ? (
        <Chip
          label="Remove view"
          icon="minus"
          onPress={() => onRemove(currentId)}
        />
      ) : (
        <Chip label="Save view" icon="plus" onPress={onSave} />
      )}
    </ScrollView>
  );
}

type SplitChipProps = {
  splitBy: BreakdownBy | null;
  options: readonly BreakdownBy[];
  groups: readonly NamedGroup[];
  onChange: (splitBy: BreakdownBy | null) => void;
};

/** "Split by" with a picker of second dimensions. */
function SplitChip({ splitBy, options, groups, onChange }: SplitChipProps) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Chip
        label={
          splitBy ? `Split by ${breakdownLabel(splitBy, groups)}` : "Split by"
        }
        selected={splitBy !== null}
        trailingIcon="chevron.down"
        accessibilityLabel={`Split by, ${splitBy ? breakdownLabel(splitBy, groups) : "none"}`}
        onPress={() => setOpen(true)}
      />
      <OptionPicker<BreakdownBy | null>
        visible={open}
        title="Split by"
        options={[
          { value: null, label: "None" },
          ...options.map((o) => ({
            value: o,
            label: breakdownLabel(o, groups),
          })),
        ]}
        selected={splitBy}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

type CrumbsProps = {
  path: readonly { name: string }[];
  onBack: (index: number) => void;
};

/** "All › Business › Software": each earlier step goes back up to that level. */
function Crumbs({ path, onBack }: CrumbsProps) {
  const names = crumbs(path as never);
  if (path.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="items-center px-5 pb-2"
      accessibilityLabel="Where you are"
    >
      {names.map((name, i) => {
        const last = i === names.length - 1;
        return (
          <View key={`${i}:${name}`} className="flex-row items-center">
            {i > 0 ? (
              <Text variant="subhead" tone="tertiary" className="px-1.5">
                ›
              </Text>
            ) : null}
            <Pressable
              role="button"
              disabled={last}
              scale={1}
              dimTo={0.6}
              hitSlop={{ top: 8, bottom: 8 }}
              accessibilityLabel={last ? name : `Back to ${name}`}
              onPress={() => {
                haptic("selection");
                onBack(i);
              }}
            >
              <Text
                variant="subhead"
                tone={last ? "default" : "accent"}
                className={last ? "font-medium" : undefined}
                numberOfLines={1}
              >
                {name}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

export { Crumbs, SplitChip, ViewsRow };
