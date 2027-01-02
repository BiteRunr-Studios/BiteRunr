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
import { useOrderDraft } from "@/hooks/useOrderDraft";
import { BR, BR_FONT, BR_RADIUS } from "@/lib/br-theme";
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
  locked,
}: {
  orderId: Id<"orders">;
  orderUserId: Id<"orderUsers">;
  locations: { id: StopId; name: string }[];
  compact: boolean;
  hasItems: boolean;
  locked: boolean;
}) {
  const navigation = useNavigation();
  const [stopId, setStopId] = useState<StopId>();
  const { draft, edit, clear } = useOrderDraft(orderUserId);
  const [dictating, setDictating] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const replace = useMutation(api.orderItems.replaceForUserLocation);
  const setStatus = useMutation(api.orderUsers.setStatus);
  const saved = useQuery(
    api.orderItems.listForOrderUser,
    hasItems ? { orderUserId } : "skip",
  );
  const loading = !draft || (hasItems && saved === undefined);
  const savedByStop = new Map<StopId, string[]>();
  for (const item of saved ?? []) {
    const stop = savedByStop.get(item.orderLocationId);
    if (stop) stop.push(item.text);
    else savedByStop.set(item.orderLocationId, [item.text]);
  }
  const stops = locations.map((location) => {
    const previous = savedByStop.get(location.id)?.join("\n") ?? "";
    const unsent = draft?.[location.id];
    const value = unsent?.base === previous ? unsent.text : previous;
    const items = lines(value);
    return {
      ...location,
      previous,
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
    if (submitting.current || loading || locked) return;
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
      if (!back) await setStatus({ orderId, status: "done" });
      clear();
      if (back) navigation.dispatch(back);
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
                onPress: () => {
                  clear();
                  navigation.dispatch(back);
                },
              },
            ]
          : undefined,
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  usePreventRemove(saving || (!locked && changed.length > 0), ({ data }) => {
    void save(data.action);
  });

  // Don’t reopen dictation if ordering resumes.
  if (locked && dictating) setDictating(false);

  // Once pickup starts nothing can be sent, but the draft stays visible and
  // becomes editable again if ordering resumes.
  if (locked) {
    if (loading || saving || !changed.length) return null;
    return (
      <View className="gap-2">
        <BrText variant="eyebrow" color={BR.ink}>
          Not sent
        </BrText>
        <BrText color={BR.ink2}>
          Pickup started before these changes were sent. We’ve kept them here.
        </BrText>
        {changed.map((stop) => (
          <View key={stop.id}>
            {stops.length > 1 && (
              <BrText color={BR.ink3} variant="meta">
                {stop.name}
              </BrText>
            )}
            <BrText>{stop.items.join("\n") || "No items"}</BrText>
          </View>
        ))}
      </View>
    );
  }

  if (!selected)
    return <BrText color={BR.ink2}>No pickup spots are available.</BrText>;
  if (loading && !saving) return <ActivityIndicator color={BR.orange} />;

  const change = (text: string) => edit(selected.id, selected.previous, text);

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
          <BrButton
            size="sm"
            variant="plain"
            icon="Mic"
            label="Say it instead"
            disabled={saving}
            onPress={() => {
              Keyboard.dismiss();
              setDictating(true);
            }}
          />
        )}
        {dictating && (
          <VoiceOrder
            onClose={() => setDictating(false)}
            orderUserId={orderUserId}
            locationId={selected.id}
            items={selected.items}
            onApply={(items) => change(items.join("\n"))}
          />
        )}
      </View>
      <TextInput
        key={selected.id}
        value={selected.value}
        onChangeText={change}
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
            ? `Send my order · ${count} ${count === 1 ? "item" : "items"}`
            : "I’m not ordering"
        }
        variant={count ? "primary" : "ghost"}
        loading={saving}
        onPress={() => void save()}
      />
    </View>
  );
}
