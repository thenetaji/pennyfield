import { Modal, ScrollView, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SheetBar } from "@pennyfield/ui";
import type { CategoryRow } from "@/db/schema";

import { CategoryGrid } from "./category-grid";

type CategoryPickerProps = {
  visible: boolean;
  categories: readonly CategoryRow[];
  selected: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
};

/** Single-choice category sheet for forms that have no draft store of their own. */
function CategoryPicker({
  visible,
  categories,
  selected,
  onSelect,
  onClose,
}: CategoryPickerProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <View className="flex-1 bg-bg">
          <SheetBar
            title="Category"
            right={{ label: "Cancel", onPress: onClose }}
          />
          <ScrollView
            contentContainerClassName="pb-8"
            showsVerticalScrollIndicator={false}
          >
            <CategoryGrid
              categories={categories}
              selected={selected ? [selected] : []}
              onToggle={(id) => {
                onSelect(id);
                onClose();
              }}
            />
          </ScrollView>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

export { CategoryPicker };
