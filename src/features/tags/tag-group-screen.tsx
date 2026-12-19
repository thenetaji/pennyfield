import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as React from "react";
import { Alert, ScrollView, View } from "react-native";

import {
  Input,
  ListGroup,
  ListRow,
  OptionPicker,
  showToast,
  Switch,
  Text,
} from "@pennyfield/ui";
import { useActions } from "@/data/actions";
import { useTagGroups, useTags } from "@/data/hooks";
import { ValidationError } from "@/db/errors";
import { FormRow } from "@/features/entry/form-row";
import { haptic } from "@pennyfield/theme";

import { TagPill } from "./tag-pill";

/**
 * One tag group: its name, whether an entry takes one tag of it or several, the tag new entries start with, and
 * which tags it holds. `id` is "new" to make one.
 */
export function TagGroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const actions = useActions();
  const groups = useTagGroups();
  const tags = useTags();
  const creating = id === "new";
  const group = creating ? undefined : groups.find((g) => g.id === id);
  const [name, setName] = React.useState(group?.name ?? "");
  const [picking, setPicking] = React.useState(false);
  const leaving = React.useRef(false);

  React.useEffect(() => {
    if (!creating && !group && !leaving.current && router.canGoBack())
      router.back();
  }, [creating, group, router]);

  const members = group ? tags.filter((t) => t.groupId === group.id) : [];
  const others = tags.filter((t) => t.groupId === null);

  const saveName = () => {
    const clean = name.trim();
    if (clean === "" || clean === group?.name) return;
    try {
      if (creating) {
        const made = actions.tags.groups.create({ name: clean });
        haptic("success");
        leaving.current = true;
        router.replace({
          pathname: "/tags/group/[id]",
          params: { id: made.id },
        });
      } else if (group) actions.tags.groups.update(group.id, { name: clean });
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      haptic("error");
      showToast({
        message:
          error.code === "duplicate_name"
            ? "A group has that name"
            : "Name the group",
        haptic: false,
      });
    }
  };

  const remove = () => {
    if (!group) return;
    Alert.alert(
      `Delete ${group.name}?`,
      "Its tags stay on their entries as ordinary tags.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            leaving.current = true;
            actions.tags.groups.delete(group.id);
            haptic("success");
            if (router.canGoBack()) router.back();
          },
        },
      ],
    );
  };

  const starts = members.find((t) => t.id === group?.defaultTagId);

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 pb-12 pt-4"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen
        options={{ title: creating ? "New group" : (group?.name ?? "Group") }}
      />
      <ListGroup footer="A group holds tags that answer one question, like who it was for or which project.">
        <FormRow label="Name">
          <Input
            variant="inline"
            value={name}
            onChangeText={setName}
            onBlur={saveName}
            onSubmitEditing={saveName}
            placeholder="Required"
            returnKeyType="done"
            autoCapitalize="sentences"
            autoCorrect={false}
            autoFocus={creating}
            maxLength={24}
            accessibilityLabel="Name"
            className="h-6 min-h-0 flex-1 py-0 text-right"
          />
        </FormRow>
      </ListGroup>
      {group ? (
        <>
          <ListGroup footer="With one per entry, the group's totals in Insights add up to the whole.">
            <FormRow label="One per entry">
              <Switch
                value={group.exclusive}
                onValueChange={(exclusive) =>
                  actions.tags.groups.update(group.id, { exclusive })
                }
                accessibilityLabel="One tag per entry"
              />
            </FormRow>
            <ListRow
              label="New entries start as"
              value={starts?.name ?? "None"}
              chevron
              onPress={() => setPicking(true)}
            />
          </ListGroup>
          <View className="gap-2.5 px-5">
            <Text
              variant="footnote"
              tone="secondary"
              accessibilityRole="header"
            >
              In this group
            </Text>
            <View className="flex-row flex-wrap gap-2.5">
              {members.map((tag) => (
                <TagPill
                  key={tag.id}
                  name={tag.name}
                  color={tag.color}
                  size="md"
                  selected
                  onPress={() => actions.tags.update(tag.id, { groupId: null })}
                />
              ))}
              {members.length === 0 ? (
                <Text variant="callout" tone="tertiary">
                  None yet
                </Text>
              ) : null}
            </View>
            {others.length > 0 ? (
              <>
                <Text
                  variant="footnote"
                  tone="secondary"
                  className="pt-2"
                  accessibilityRole="header"
                >
                  Add a tag
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {others.map((tag) => (
                    <TagPill
                      key={tag.id}
                      name={tag.name}
                      color={tag.color}
                      size="md"
                      onPress={() =>
                        actions.tags.update(tag.id, { groupId: group.id })
                      }
                    />
                  ))}
                </View>
              </>
            ) : null}
          </View>
          <ListGroup>
            <ListRow
              label="Delete group"
              destructive
              centered
              onPress={remove}
            />
          </ListGroup>
          <OptionPicker<string | null>
            visible={picking}
            title="New entries start as"
            options={[
              { value: null, label: "None" },
              ...members.map((t) => ({ value: t.id, label: t.name })),
            ]}
            selected={group.defaultTagId}
            onSelect={(defaultTagId) =>
              actions.tags.groups.update(group.id, { defaultTagId })
            }
            onClose={() => setPicking(false)}
          />
        </>
      ) : null}
    </ScrollView>
  );
}
