import { useRouter } from "expo-router";
import * as React from "react";
import { View } from "react-native";

import { Input, Pressable, SheetBar, SheetScroll, Text } from "@pennyfield/ui";
import { useActions } from "@/data/actions";
import { useTagGroups, useTags } from "@/data/hooks";
import { ValidationError } from "@/db/errors";
import { useDraftStore } from "@/features/transaction-form/store";
import { AppIcon } from "@pennyfield/icons";
import { Pop } from "@pennyfield/motion";
import { haptic, useTokens } from "@pennyfield/theme";

import {
  canCreateTag,
  matchesQuery,
  nextTagColor,
  tagSections,
  TAG_COLORS,
  toggleTag,
} from "./model";
import { TagPill } from "./tag-pill";

/**
 * Tags as coloured pills, one section per tag group, with a field that searches and creates. In a one-per-entry
 * group, picking a tag replaces the group's other tag. Writes the draft as you tap.
 */
export function TagsSheet() {
  const router = useRouter();
  const actions = useActions();
  const { colors, category } = useTokens();
  const tags = useTags();
  const groups = useTagGroups();
  const tagIds = useDraftStore((s) => s.tagIds);
  const [query, setQuery] = React.useState("");
  const [picked, setPicked] = React.useState<string | null>(null);

  const clean = query.trim().replace(/\s+/g, " ");
  const creating = canCreateTag(clean, tags);
  const color = picked ?? nextTagColor(tags);
  const shown = clean ? tags.filter((t) => matchesQuery(t.name, clean)) : tags;

  const toggle = (id: string) =>
    useDraftStore.getState().patch({
      tagIds: toggleTag(useDraftStore.getState().tagIds, id, tags, groups),
    });
  const sections = tagSections(groups, shown);

  const create = () => {
    try {
      const tag = actions.tags.create({ name: clean, color });
      const s = useDraftStore.getState();
      s.patch({ tagIds: [...s.tagIds, tag.id] });
      haptic("success");
      setQuery("");
      setPicked(null);
    } catch (error) {
      if (error instanceof ValidationError) haptic("error");
      else throw error;
    }
  };

  return (
    <SheetScroll
      header={
        <>
          <SheetBar
            title="Tags"
            right={{ label: "Done", onPress: () => router.back(), primary: true }}
          />
          <View className="px-4 pb-3 pt-1">
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder="Search or create a tag"
              accessibilityLabel="Search tags"
              autoCapitalize="sentences"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={creating ? create : undefined}
            />
            <Text variant="footnote" tone="secondary" className="px-1 pt-2">
              Optional labels across categories, like a trip, an event or office.
              A payment can have several.
            </Text>
          </View>
        </>
      }
      bodyClassName="gap-6 px-4 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      {creating ? (
        <View
          className="gap-3 rounded-[18px] bg-surface p-4"
          style={{ borderWidth: 1, borderColor: colors.border }}
        >
          <View className="flex-row flex-wrap gap-3">
            {TAG_COLORS.map((key) => (
              <Pressable
                key={key}
                role="button"
                accessibilityLabel={`Colour ${key}`}
                accessibilityState={{ selected: key === color }}
                haptic="selection"
                scale={0.9}
                hitSlop={4}
                onPress={() => setPicked(key)}
              >
                <Pop active={key === color}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      padding: 2,
                      borderWidth: 2,
                      borderColor: key === color ? colors.text : "transparent",
                    }}
                  >
                    <View
                      style={{
                        flex: 1,
                        borderRadius: 12,
                        backgroundColor: category[key],
                      }}
                    />
                  </View>
                </Pop>
              </Pressable>
            ))}
          </View>
          <Pressable
            role="button"
            accessibilityLabel={`Create ${clean}`}
            haptic="light"
            onPress={create}
            className="h-11 flex-row items-center justify-center gap-2 rounded-[12px] bg-accent"
          >
            <AppIcon name="add" size={15} color={colors.onAccent} />
            <Text
              variant="headline"
              numberOfLines={1}
              style={{ color: colors.onAccent }}
            >
              Create “{clean}”
            </Text>
          </Pressable>
        </View>
      ) : null}
      {sections.length > 0 ? (
        sections.map((section) => (
          <View key={section.group?.id ?? "free"} className="gap-2.5">
            {sections.length > 1 || section.group ? (
              <Text
                variant="footnote"
                tone="secondary"
                className="px-1"
                accessibilityRole="header"
              >
                {section.group
                  ? section.group.exclusive
                    ? `${section.group.name} · pick one`
                    : section.group.name
                  : "Other tags"}
              </Text>
            ) : null}
            <View className="flex-row flex-wrap gap-2.5">
              {section.tags.map((tag) => (
                <TagPill
                  key={tag.id}
                  name={tag.name}
                  color={tag.color}
                  size="md"
                  selected={tagIds.includes(tag.id)}
                  onPress={() => toggle(tag.id)}
                />
              ))}
            </View>
          </View>
        ))
      ) : creating ? null : (
        <Text variant="callout" tone="secondary" className="px-1">
          No tags yet
        </Text>
      )}
    </SheetScroll>
  );
}
