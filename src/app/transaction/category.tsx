import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import { useShallow } from "zustand/react/shallow";

import { IconTile, Pressable, SheetBar, SheetScroll, Text } from "@pennyfield/ui";
import { useCategories } from "@/data/hooks";
import { updateSplitLine } from "@/features/transaction-form/logic";
import { useDraftStore } from "@/features/transaction-form/store";
import { haptic, useTokens } from "@pennyfield/theme";
import type { CategoryColorKey } from "@pennyfield/theme";

/** Category grid sheet: 4 columns; writes to the draft (single category or the split line being picked). */
export default function CategorySheet() {
  const router = useRouter();
  const { colors } = useTokens();
  const { kind, categoryId, splits, pickingLine } = useDraftStore(
    useShallow((s) => ({
      kind: s.kind,
      categoryId: s.categoryId,
      splits: s.splits,
      pickingLine: s.pickingLine,
    })),
  );
  const categories = useCategories(kind === "income" ? "income" : "expense");
  const current = pickingLine
    ? splits?.find((l) => l.key === pickingLine)?.categoryId
    : categoryId;

  const choose = (id: string) => {
    haptic("selection");
    const s = useDraftStore.getState();
    if (s.pickingLine && s.splits)
      s.patch({
        splits: updateSplitLine(s.splits, s.pickingLine, { categoryId: id }),
      });
    else s.patch({ categoryId: id });
    s.setPickingLine(null);
    router.back();
  };

  return (
    <SheetScroll
      header={
        <>
          <SheetBar
            title="Category"
            left={{ label: "Manage", onPress: () => router.push("/settings/categories" as Href), accessibilityLabel: "Manage categories" }}
            right={{ label: "Cancel", onPress: () => router.back() }}
          />
        </>
      }
      bodyClassName="flex-row flex-wrap px-2 pb-8 pt-2"
    >
      <Text variant="footnote" tone="secondary" className="w-full px-3 pb-3">
        {kind === "income"
          ? "Where this money came from. Each entry has one, and Insights add up by category."
          : "What this money was spent on. Each payment has one, and Insights and budgets add up by category."}
      </Text>
      {categories.map((category) => {
        const selected = category.id === current;
        return (
          <View key={category.id} className="w-1/4 items-center px-1 pb-4">
            <Pressable
              role="button"
              accessibilityLabel={category.name}
              accessibilityState={{ selected }}
              onPress={() => choose(category.id)}
              className="w-full items-center gap-1.5"
            >
              <View
                className="items-center justify-center rounded-full p-[3px]"
                style={
                  selected
                    ? { borderWidth: 2, borderColor: colors.accent }
                    : { borderWidth: 2, borderColor: "transparent" }
                }
              >
                <IconTile
                  icon={category.icon}
                  color={category.color as CategoryColorKey}
                  size={46}
                />
              </View>
              <Text
                variant="caption"
                tone={selected ? "accent" : "secondary"}
                numberOfLines={2}
                className="text-center"
              >
                {category.name}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </SheetScroll>
  );
}
