import type { ReactNode } from "react";
import { View } from "react-native";

import { Pressable } from "../ui/pressable";
import { Text } from "../ui/text";
import { pressOpacity } from "@pennyfield/theme";

type SectionHeaderProps = {
  title: string;
  titleInfo?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
};

function SectionHeader({ title, titleInfo, actionLabel, onAction }: SectionHeaderProps) {
  const heading = (
    <Text
      variant="headline"
      accessibilityRole="header"
      className="text-[20px] font-bold leading-[25px] tracking-[-0.35px]"
    >
      {title}
    </Text>
  );
  return (
    <View className="flex-row items-baseline justify-between px-5 pb-3 pt-8">
      {titleInfo ? (
        <View className="flex-row items-center gap-2">{heading}{titleInfo}</View>
      ) : heading}
      {actionLabel ? (
        <Pressable
          role="button"
          scale={1}
          dimTo={pressOpacity.text}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={onAction}
          className="justify-center"
        >
          <Text variant="subhead" tone="accent" className="font-medium">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export { SectionHeader };
export type { SectionHeaderProps };
