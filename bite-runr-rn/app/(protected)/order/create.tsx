import { DeliPage, DeliSheet } from "@/components/br/page";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useCreateOrder } from "@/lib/hooks/use-order-api";
import Icon, { type IconName } from "@/components/common/icon";
import { runDetails } from "@/lib/run-flow";
import {
  BrText,
  BrAvatar,
  BrButton,
  BrIconButton,
  BrInput,
  DeliCheck,
  SandwichRunr,
} from "@/components/br";
import { BR } from "@/lib/br-theme";

function parseReorderLocationNames(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed))
      return parsed
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter(Boolean);
  } catch {}
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function Option({
  icon,
  label,
  onPress,
  expanded,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 active:opacity-60"
    >
      <Icon name={icon} size={20} color={BR.ink2} />
      <BrText className="flex-1" weight="semibold">
        {label}
      </BrText>
      <Icon
        name={expanded ? "ChevronUp" : "ChevronRight"}
        size={18}
        color={BR.ink3}
      />
    </Pressable>
  );
}

// Only subscribe to squads and the address book while picking people.
function PeoplePicker({
  selected,
  onChange,
  close,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const friends = useQuery(api.friends.list);
  const currentUser = useQuery(api.users.getCurrentUser);
  const squads = useQuery(api.squads.list);
  const selectedIds = new Set(selected);
  const search = query.trim().toLowerCase();
  const matches = friends?.filter((friend) =>
    `${friend.firstName} ${friend.lastName}`.toLowerCase().includes(search),
  );
  function toggle(ids: string[]) {
    const group = new Set(ids);
    onChange(
      ids.every((id) => selectedIds.has(id))
        ? selected.filter((id) => !group.has(id))
        : [...new Set([...selected, ...ids])],
    );
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <DeliSheet>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
          style={{ backgroundColor: BR.paper }}
        >
          <View className="flex-1 px-6 pt-6">
            <View className="mb-4 flex-row items-center justify-between gap-3">
              <BrText variant="h2" className="flex-1">
                Invite friends
              </BrText>
              {selected.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onChange([])}
                  className="min-h-11 justify-center"
                >
                  <BrText weight="bold" color={BR.orangeDeep}>
                    Clear all
                  </BrText>
                </Pressable>
              )}
            </View>
            {friends && friends.length > 6 && (
              <BrInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search friends"
                accessibilityLabel="Search friends"
                leftIcon="Search"
                clearButtonMode="while-editing"
              />
            )}
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={matches}
              keyExtractor={(friend) => friend.id}
              contentContainerClassName="pb-5"
              ListHeaderComponent={
                !search && currentUser && squads?.length ? (
                  <View className="flex-row flex-wrap gap-2 py-3">
                    {squads.map((squad) => {
                      const ids = squad.memberIds.filter(
                        (id) => id !== currentUser._id,
                      );
                      if (!ids.length) return null;
                      const checked = ids.every((id) => selectedIds.has(id));
                      return (
                        <Pressable
                          key={squad.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          onPress={() => toggle(ids)}
                          className="min-h-11 max-w-full flex-row items-center gap-2 rounded-xl px-4"
                          style={{
                            backgroundColor: checked ? BR.ink : BR.paper2,
                          }}
                        >
                          <Icon
                            name={checked ? "Check" : "Users"}
                            color={checked ? BR.paper : BR.ink}
                            size={16}
                          />
                          <BrText
                            className="shrink"
                            weight="bold"
                            color={checked ? BR.paper : BR.ink}
                          >
                            {squad.name}
                          </BrText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null
              }
              ListEmptyComponent={
                friends === undefined ? (
                  <ActivityIndicator color={BR.orange} />
                ) : (
                  <BrText className="py-5" color={BR.ink2}>
                    {search
                      ? "No friends match that name."
                      : "You can share a link or QR code with anyone after you start the order."}
                  </BrText>
                )
              }
              renderItem={({ item }) => {
                const name = `${item.firstName} ${item.lastName}`.trim();
                const checked = selectedIds.has(item.id);
                return (
                  <Pressable
                    accessibilityLabel={name}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => toggle([item.id])}
                    className="min-h-16 flex-row items-center gap-3"
                  >
                    <BrAvatar
                      name={name}
                      avatarUrl={item.avatarUrl}
                      size={40}
                    />
                    <BrText weight="semibold" className="flex-1">
                      {name}
                    </BrText>
                    <Icon
                      name={checked ? "CircleCheck" : "Circle"}
                      size={24}
                      color={checked ? BR.orangeDeep : BR.line2}
                    />
                  </Pressable>
                );
              }}
            />
            <BrButton
              size="lg"
              label={
                selected.length ? `Done · ${selected.length} selected` : "Done"
              }
              onPress={close}
              style={{ marginVertical: 12 }}
            />
          </View>
        </KeyboardAvoidingView>
      </DeliSheet>
    </Modal>
  );
}

export default function CreateOrder() {
  const insets = useSafeAreaInsets();
  const { reorderName, reorderLocationNames, reorderFriendIds } =
    useLocalSearchParams<{
      reorderName?: string;
      reorderLocationNames?: string;
      reorderFriendIds?: string;
    }>();
  const [spots, setSpots] = useState(() => {
    const pre = parseReorderLocationNames(reorderLocationNames);
    return (pre.length ? pre : [""]).map((value, id) => ({ value, id }));
  });
  const nextSpotId = useRef(spots.length);
  const [name, setName] = useState(
    reorderName === spots[0].value ? "" : (reorderName ?? ""),
  );
  const [comments, setComments] = useState("");
  const [invitees, setInvitees] = useState<string[]>(() => [
    ...new Set(reorderFriendIds?.split(",").filter(Boolean) ?? []),
  ]);
  const [picking, setPicking] = useState(false);
  const [more, setMore] = useState(!!name || spots.length > 1);
  const createOrder = useCreateOrder();
  const details = runDetails(
    name,
    spots.map((spot) => spot.value),
  );
  const submitting = useRef(false);

  async function start() {
    if (!details || submitting.current) return;
    submitting.current = true;
    Keyboard.dismiss();
    try {
      const orderId = await createOrder.mutateAsync({
        ...details,
        comments: comments.trim() || null,
        friendIds: invitees,
      });
      router.replace(`/(protected)/order/${orderId}`);
    } catch (error) {
      submitting.current = false;
      Alert.alert(
        "Couldn’t start the order",
        error instanceof Error ? error.message : "Try again.",
      );
    }
  }

  return (
    <DeliPage vertical="top">
      <View className="px-6 py-2">
        <BrIconButton
          name="ChevronLeft"
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-6 pb-6 pt-2"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <DeliCheck size={6} />
          <View className="flex-row items-center gap-2 py-3">
            <BrText variant="h1" className="flex-1">
              {reorderName ? "Order again" : "Where to?"}
            </BrText>
            <SandwichRunr width={94} />
          </View>
          <View className="gap-3">
            {spots.map(({ id, value }, i) => (
              <View key={id} className="flex-row items-center gap-2">
                <View className="flex-1">
                  <BrInput
                    leftIcon="MapPin"
                    value={value}
                    onChangeText={(text) =>
                      setSpots((prev) =>
                        prev.map((spot) =>
                          spot.id === id ? { id, value: text } : spot,
                        ),
                      )
                    }
                    accessibilityLabel={`Pickup stop ${i + 1}`}
                    placeholder={
                      i === 0 ? "Restaurant or pickup spot" : `Stop ${i + 1}`
                    }
                    autoFocus={!value && (i > 0 || !reorderName)}
                    returnKeyType="done"
                    clearButtonMode="while-editing"
                    autoCapitalize="words"
                  />
                </View>
                {spots.length > 1 && (
                  <BrIconButton
                    name="X"
                    accessibilityLabel={`Remove stop ${i + 1}`}
                    onPress={() =>
                      setSpots((prev) => prev.filter((spot) => spot.id !== id))
                    }
                  />
                )}
              </View>
            ))}
          </View>
          <View className="mt-4">
            <Option
              icon="UserPlus"
              label={
                invitees.length
                  ? `${invitees.length} selected to invite`
                  : "Invite friends"
              }
              onPress={() => {
                Keyboard.dismiss();
                setPicking(true);
              }}
            />
            <View style={{ height: 1, backgroundColor: BR.line }} />
            <Option
              icon="SlidersHorizontal"
              expanded={more}
              label={
                more
                  ? "Order details"
                  : name || comments || "More stops, name or note"
              }
              onPress={() => {
                Keyboard.dismiss();
                setMore(!more);
              }}
            />
          </View>
          {more && (
            <View className="gap-3">
              <Pressable
                accessibilityRole="button"
                className="min-h-11 flex-row items-center gap-2"
                onPress={() => {
                  const id = nextSpotId.current++;
                  setSpots((prev) => [...prev, { id, value: "" }]);
                }}
              >
                <Icon name="Plus" size={18} color={BR.orangeDeep} />
                <BrText color={BR.orangeDeep} weight="bold">
                  Add another stop
                </BrText>
              </Pressable>
              <BrInput
                value={name}
                onChangeText={setName}
                accessibilityLabel="Optional order name"
                placeholder="Order name (optional)"
                returnKeyType="done"
              />
              <BrInput
                value={comments}
                onChangeText={setComments}
                accessibilityLabel="Optional group note"
                placeholder="Note for the group"
                returnKeyType="done"
              />
            </View>
          )}
        </ScrollView>
        <View
          className="px-6 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <BrButton
            label={
              invitees.length
                ? `Start & invite ${invitees.length}`
                : "Start group order"
            }
            loading={createOrder.isPending}
            disabled={!details}
            size="lg"
            onPress={start}
          />
        </View>
      </KeyboardAvoidingView>
      {picking && (
        <PeoplePicker
          selected={invitees}
          onChange={setInvitees}
          close={() => setPicking(false)}
        />
      )}
    </DeliPage>
  );
}
