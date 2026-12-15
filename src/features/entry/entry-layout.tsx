import * as React from "react";
import { ScrollView, View } from "react-native";

import { useKeyboardState } from "./use-keyboard-inset";

type EntryLayoutProps = {
  /** Scrolling content: the readout first, then the grouped fields. */
  children: React.ReactNode;
  /** Pinned under the content; omitted while a text field has the keyboard. */
  keypad?: React.ReactNode;
};

/** Sheet body: scrolling fields over an optional pinned keypad, the same shape as the add sheet. */
function EntryLayout({ children, keypad }: EntryLayoutProps) {
  const { inset: keyboardInset, visible: keyboardVisible } = useKeyboardState();
  return (
    <View className="flex-1 overflow-hidden bg-bg">
      <View className="flex-1" style={{ paddingBottom: keyboardInset }}>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-4 pb-6 pt-2"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {keyboardVisible ? null : keypad}
      </View>
    </View>
  );
}

export { EntryLayout };
