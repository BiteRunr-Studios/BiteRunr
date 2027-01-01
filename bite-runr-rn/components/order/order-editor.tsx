import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import {
  useNavigation,
  usePreventRemove,
  type NavigationAction,
} from "@react-navigation/native";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { BrButton, BrText } from "@/components/br";
import { BR, BR_FONT, BR_RADIUS } from "@/lib/br-theme";
import Icon from "@/components/common/icon";
import { VoiceOrder } from "./voice-order";

type StopId = Id<"orderLocations">;

function lines(text: string) {
  return text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function OrderEditor({
  compact,
  orderId,
  orderUserId,
  locations,
  hasItems,
}: {
  orderId: Id<"orders">;
  orderUserId: Id<"orderUsers">;
  locations: { id: StopId; name: string }[];
  compact: boolean;
  hasItems: boolean;
}) {
  const navigation = useNavigation();
  const [stopId, setStopId] = useState<StopId>();
  const [draft, setDraft] = useState<Record<StopId, string>>({});
  const [dictating, setDictating] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const replace = useMutation(api.orderItems.replaceForUserLocation);
  const setStatus = useMutation(api.orderUsers.setStatus);
  const saved = useQuery(
    api.orderItems.listForOrderUser,
    hasItems ? { orderUserId } : "skip",
  );
  const loading = hasItems && saved === undefined;
  const savedByStop = new Map<StopId, string[]>();
  for (const item of saved ?? []) {
    const stop = savedByStop.get(item.orderLocationId);
    if (stop) stop.push(item.text);
    else savedByStop.set(item.orderLocationId, [item.text]);
  }
  const stops = locations.map((location) => {
    const previous = savedByStop.get(location.id)?.join("\n") ?? "";
    const value = draft[location.id] ?? previous;
    const items = lines(value);
    return {
      ...location,
      value,
      items,
      changed: items.join("\n") !== previous,
    };
  });
  const selected = stops.find((stop) => stop.id === stopId) ?? stops[0];
  const changed = stops.filter((stop) => stop.changed);
  const count = stops.reduce((total, stop) => total + stop.items.length, 0);

  // Keep drafts per stop. Switching restaurants is local, and only the
  // explicit finish action can tell the runner that this member is done.
  async function save(back?: NavigationAction) {
    if (submitting.current || loading) return;
    submitting.current = true;
    setSaving(true);
    Keyboard.dismiss();
    try {
      await Promise.all(
        changed.map((stop) =>
          replace({
            orderUserId,
            orderLocationId: stop.id,
            text: stop.items.join("\n"),
          }),
        ),
      );
      if (back) navigation.dispatch(back);
      else await setStatus({ orderId, status: "done" });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Please try again.";
      Alert.alert(
        "Couldn’t save your order",
        message,
        back
          ? [
              { text: "Keep editing", style: "cancel" },
              {
                text: "Discard edits",
                style: "destructive",
                onPress: () => navigation.dispatch(back),
              },
            ]
          : undefined,
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  usePreventRemove(saving || changed.length > 0, ({ data }) => {
    void save(data.action);
  });

  if (!selected)
    return <BrText color={BR.ink2}>No pickup spots are available.</BrText>;
  if (loading && !saving) return <ActivityIndicator color={BR.orange} />;

  function edit(value: string) {
    setDraft((previous) => ({ ...previous, [selected.id]: value }));
  }

  return (
    <View style={{ gap: compact ? 6 : 12 }}>
      {stops.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-2"
        >
          {stops.map((stop) => {
            const active = stop.id === selected.id;
            return (
              <Pressable
                key={stop.id}
                disabled={saving}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setStopId(stop.id)}
                className="min-h-11 justify-center rounded-xl px-4"
                style={{ backgroundColor: active ? BR.ink : BR.paper2 }}
              >
                <BrText color={active ? BR.card : BR.ink} weight="bold">
                  {stop.name}
                  {stop.items.length > 0 ? ` · ${stop.items.length}` : ""}
                </BrText>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <View className="flex-row items-center justify-between">
        <BrText variant="eyebrow" color={BR.ink}>
          Your order
        </BrText>
        {Platform.OS !== "web" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dictate your order"
            onPress={() => {
              Keyboard.dismiss();
              setDictating(true);
            }}
            disabled={saving}
            className="min-h-11 flex-row items-center gap-1.5"
          >
            <Icon name="Mic" size={16} color={BR.orangeDeep} />
            <BrText weight="bold" color={BR.orangeDeep}>
              Dictate
            </BrText>
          </Pressable>
        )}
        {dictating && (
          <VoiceOrder
            onClose={() => setDictating(false)}
            orderUserId={orderUserId}
            locationId={selected.id}
            items={selected.items}
            onApply={(items) => edit(items.join("\n"))}
          />
        )}
      </View>
      <TextInput
        key={selected.id}
        value={selected.value}
        onChangeText={edit}
        multiline
        textAlignVertical="top"
        accessibilityLabel={`Your order from ${selected.name}, one item per line`}
        placeholder={"Turkey club, no mayo\nLarge fries"}
        placeholderTextColor={BR.ink3}
        selectionColor={BR.orange}
        editable={!saving}
        style={{
          minHeight: compact ? 84 : 116,
          maxHeight: compact ? 104 : 210,
          backgroundColor: BR.card,
          color: BR.ink,
          borderRadius: BR_RADIUS.md,
          borderWidth: 1.5,
          borderColor: BR.line2,
          padding: 16,
          paddingTop: 14,
          fontFamily: BR_FONT.displayMedium,
          fontSize: 18,
          lineHeight: 26,
        }}
      />
      <BrText color={BR.ink3} variant="meta">
        One item per line. No prices needed.
      </BrText>
      <BrButton
        label={
          count
            ? `Done ordering · ${count} ${count === 1 ? "item" : "items"}`
            : "I’m not ordering"
        }
        variant={count ? "primary" : "ghost"}
        loading={saving}
        onPress={() => void save()}
      />
    </View>
  );
}
