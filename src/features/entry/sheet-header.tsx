import { SheetBar } from "@pennyfield/ui";
import * as React from "react";
import { Platform } from "react-native";

type SheetHeaderOptions = {
  title: string;
  onCancel: () => void;
  onSave: () => void;
  saveDisabled?: boolean;
  saveLabel?: string;
};

/**
 * In-sheet toolbar: Cancel, title, Save. Drawn in the content like the add sheet, because iOS 26 form sheets with a
 * native header rendered the body blank. The route hides the native header (formSheet in app/_layout.tsx).
 */
export function useSheetHeader({
  title,
  onCancel,
  onSave,
  saveDisabled = false,
  saveLabel = "Save",
}: SheetHeaderOptions): React.ReactElement {
  return (
    <SheetBar
      title={title}
      left={{ label: "Cancel", onPress: onCancel }}
      right={{ label: saveLabel, onPress: onSave, primary: true, disabled: saveDisabled }}
      className="bg-bg"
      style={{ marginTop: Platform.OS === "ios" ? 8 : 0 }}
    />
  );
}
