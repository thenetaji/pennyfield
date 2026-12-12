import * as React from "react";
import { ScrollView, View } from "react-native";

import { IconTile, ListGroup, ListRow, SegmentedControl, Text } from "@studio/ui";
import { useSetting } from "@/data/hooks";
import { AppIcon, useIconPrefs, type IconBackground, type IconStyle } from "@studio/icons";
import { haptic, useTokens, type CategoryColorKey } from "@studio/theme";

const LOOKS = [
  { value: "flat", label: "Flat" },
  { value: "outline", label: "Outline" },
  { value: "glass", label: "Glass" },
  { value: "graphite", label: "Graphite" },
] as const;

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

export default function Appearance() {
  const { colors } = useTokens();
  const [look, setLook] = useSetting("surface_look");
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

      <View>
        <SectionTitle>Look</SectionTitle>
        <View className="px-4">
          <SegmentedControl
            accessibilityLabel="Look"
            values={LOOKS.map((option) => option.label)}
            selectedIndex={LOOKS.findIndex((option) => option.value === look)}
            onChange={(index) => setLook(LOOKS[index]!.value)}
          />
        </View>
      </View>

      <View>
        <SectionTitle>Icons</SectionTitle>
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
