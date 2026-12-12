import { requireOptionalNativeModule } from "expo";
import type { ImageSourcePropType } from "react-native";

/** Names match the alternate icons in app.json; "default" is the main icon. */
export const APP_ICONS: readonly { name: AppIconName; label: string; preview: ImageSourcePropType }[] = [
  { name: "default", label: "P coin", preview: require("../../assets/images/app-icons/preview-default.png") },
  { name: "Receipt", label: "Receipt", preview: require("../../assets/images/app-icons/preview-Receipt.png") },
  { name: "FieldCoin", label: "Field", preview: require("../../assets/images/app-icons/preview-FieldCoin.png") },
  { name: "Trend", label: "Trend", preview: require("../../assets/images/app-icons/preview-Trend.png") },
  { name: "Glass", label: "Glass", preview: require("../../assets/images/app-icons/preview-Glass.png") },
  { name: "Stack", label: "Stack", preview: require("../../assets/images/app-icons/preview-Stack.png") },
];

export type AppIconName = "default" | "Receipt" | "FieldCoin" | "Trend" | "Glass" | "Stack";

type NativeIcons = {
  supportsAlternateIcons: boolean;
  setAlternateAppIcon(name: string | null): Promise<string | null>;
  getAppIconName(): string | null;
};

// Optional so an over-the-air update can ship before the native build that adds the module.
const native = requireOptionalNativeModule<NativeIcons>("ExpoAlternateAppIcons");

export const appIconSupported = native?.supportsAlternateIcons ?? false;

export function currentAppIcon(): AppIconName {
  const name = native?.getAppIconName();
  return APP_ICONS.find((icon) => icon.name === name)?.name ?? "default";
}

export async function setAppIcon(name: AppIconName): Promise<void> {
  await native?.setAlternateAppIcon(name === "default" ? null : name);
}
