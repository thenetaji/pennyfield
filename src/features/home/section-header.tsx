import { View } from "react-native";

import { Pressable, Text } from "@pennyfield/ui";
import { pressOpacity } from "@pennyfield/theme";

type HomeSectionHeaderProps = {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Sentence-case block title with a quiet "See all" link. */
function HomeSectionHeader({
  title,
  actionLabel,
  onAction,
}: HomeSectionHeaderProps) {
  return (
    <View className="flex-row items-baseline justify-between px-1 pb-3">
      <Text
        variant="headline"
        accessibilityRole="header"
        className="text-[20px] font-bold leading-[25px] tracking-[-0.35px]"
      >
        {title}
      </Text>
      {actionLabel ? (
        <Pressable
          role="button"
          scale={1}
          dimTo={pressOpacity.text}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={onAction}
        >
          <Text variant="subhead" tone="accent" className="font-medium">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export { HomeSectionHeader };
