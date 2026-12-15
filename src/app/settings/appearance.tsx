import * as React from "react";
import { Image, Pressable, ScrollView, View } from "react-native";

import { IconTile, ListGroup, ListRow, Text } from "@pennyfield/ui";
import { useSetting } from "@/data/hooks";
import { APP_ICONS, appIconSupported, currentAppIcon, setAppIcon, type AppIconName } from "@/lib/app-icon";
import { AppIcon, useIconPrefs, type IconBackground, type IconStyle } from "@pennyfield/icons";
import { haptic, useTokens, type CategoryColorKey } from "@pennyfield/theme";

const ICON_LOOKS: readonly {
  label: string;
  subtitle: string;
  style: IconStyle;
  background: IconBackground;
}[] = [
  { label: "Tile", subtitle: "Filled icon on a grey tile", style: "phosphor-fill", background: "mono" },
  { label: "Line", subtitle: "Thin icon, no background", style: "lucide", background: "mono-glyph" },
];

const SAMPLES: readonly { icon: string; color: CategoryColorKey }[] = [
  { icon: "food", color: "red" },
  { icon: "groceries", color: "green" },
  { icon: "car", color: "blue" },
  { icon: "shopping", color: "pink" },
  { icon: "health", color: "teal" },
  { icon: "entertainment", color: "purple" },
];

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="footnote" tone="secondary" className="px-8 pb-2" accessibilityRole="header">
      {children}
    </Text>
  );
}

function AppIconPicker() {
  const { colors, surfaceStyle } = useTokens();
  const [current, setCurrent] = React.useState<AppIconName>(currentAppIcon);

  const choose = async (name: AppIconName) => {
    if (!appIconSupported || name === current) return;
    haptic("selection");
    const previous = current;
    setCurrent(name);
    try {
      await setAppIcon(name);
    } catch {
      setCurrent(previous);
    }
  };

  return (
    <View>
      <SectionTitle>App icon</SectionTitle>
      <View className="px-4">
        <View
          className="flex-row flex-wrap rounded-[20px] px-2 py-4"
          style={{ backgroundColor: surfaceStyle.card, borderWidth: 1, borderColor: surfaceStyle.border ?? colors.border }}
        >
          {APP_ICONS.map((icon) => {
            const on = icon.name === current;
            return (
              <Pressable
                key={icon.name}
                className="w-1/3 items-center gap-2 py-2"
                disabled={!appIconSupported}
                onPress={() => choose(icon.name)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: !appIconSupported }}
                accessibilityLabel={`${icon.label} app icon`}
              >
                <View
                  className="rounded-[22px] p-[3px]"
                  style={{ borderWidth: 2, borderColor: on ? colors.text : "transparent" }}
                >
                  <Image source={icon.preview} style={{ width: 64, height: 64, borderRadius: 15 }} />
                </View>
                <Text variant="footnote" tone={on ? "default" : "secondary"}>
                  {icon.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {appIconSupported ? null : (
        <Text variant="footnote" tone="secondary" className="px-8 pt-2">
          You can change the icon after the next app install.
        </Text>
      )}
    </View>
  );
}

export default function Appearance() {
  const { colors } = useTokens();
  const [style, setStyle] = useSetting("icon_style");
  const [background, setBackground] = useSetting("icon_background");
  const store = useIconPrefs();

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 py-4 pb-12"
    >
      <View className="px-4">
        <View
          className="flex-row justify-between rounded-[20px] bg-surface px-5 py-5"
          style={{ borderWidth: 1, borderColor: colors.border }}
          accessibilityLabel="Icon preview"
        >
          {SAMPLES.map((sample) => (
            <IconTile key={sample.icon} icon={sample.icon} color={sample.color} size={42} />
          ))}
        </View>
      </View>

      <AppIconPicker />

      <View>
        <SectionTitle>Category icons</SectionTitle>
        <ListGroup>
          {ICON_LOOKS.map((look) => {
            const on = style === look.style && background === look.background;
            return (
            <ListRow
              key={look.background}
              label={look.label}
              subtitle={look.subtitle}
              trailing={
                on ? <AppIcon name="check" size={16} color={colors.accent} /> : undefined
              }
              onPress={() => {
                if (on) return;
                haptic("selection");
                store.setStyle(look.style);
                store.setBackground(look.background);
                setStyle(look.style);
                setBackground(look.background);
              }}
            />
            );
          })}
        </ListGroup>
      </View>
    </ScrollView>
  );
}
