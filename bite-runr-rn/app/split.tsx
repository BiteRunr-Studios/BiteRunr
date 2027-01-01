import { useState } from "react";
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
  Share,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDeliLayout } from "@/lib/hooks/use-deli-layout";
import { DeliSheet } from "@/components/br/page";
import { router } from "expo-router";
import { useMutation, useQuery } from "convex/react";
import { SandwichSplit } from "@/components/br/sandwich-split";
import {
  BrAvatar,
  BrButton,
  BrIconButton,
  BrInput,
  BrText,
  DeliReceipt,
  DeliRule,
} from "@/components/br";
import Icon from "@/components/common/icon";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { BR, BR_FONT } from "@/lib/br-theme";
import { useAuth } from "@/lib/convex-auth-context";
import {
  MAX_BILL,
  MAX_PEOPLE,
  splitBill,
  splitSummary,
} from "@/lib/equal-split";
import { formatCents, priceInput } from "@/lib/money";

import { guestWebOrigin } from "@/lib/invite-links";

export default function Split() {
  const { isLoggedIn } = useAuth();
  const [amount, setAmount] = useState("");
  const [people, setPeople] = useState(2);
  const [editing, setEditing] = useState(false);
  const [tracking, setTracking] = useState(false);
  const total = BigInt(priceInput(amount)?.cents ?? 0);
  const shares = splitBill(total, people);
  const even = shares && shares[0] === shares[people - 1];
  const { width, fontScale, wide, left, right, gap } = useDeliLayout();
  const [viewport, setViewport] = useState(0);
  const tight = editing && !wide && viewport < 470;
  const available = Math.min(wide ? Math.min(left, right) : width, 480) - 84;
  const result = formatCents(shares?.[0] ?? 0n);
  const totalSize = Math.min(
    tight ? 34 : editing ? 40 : 48,
    available / (0.72 * (Math.max(4, amount.length) + 1)),
  );
  const resultSize = Math.min(
    tight ? 36 : editing ? 42 : 56,
    available / (0.71 * result.length),
  );
  const error =
    total > MAX_BILL
      ? "Enter a total up to $99,999.99."
      : total > 0n && !shares
        ? "Allow at least one cent per person."
        : null;
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace(isLoggedIn ? "/(protected)/(tabs)" : "/(auth)/sign-in");
  }

  async function shareBill() {
    if (!shares) return;
    Keyboard.dismiss();
    try {
      await Share.share({
        message: `Our bill was ${formatCents(total)} for ${people} people.\n${splitSummary(shares)}\nSplit with BiteRunr`,
      });
    } catch {
      Alert.alert("Couldn’t open sharing", "Try again in a moment.");
    }
  }

  const resultPanel = (
    <View
      accessibilityLiveRegion="polite"
      className="items-center gap-1"
      style={{ paddingTop: editing ? 3 : 12 }}
    >
      {!tight && <SandwichSplit people={people} compact={editing} />}
      <BrText variant="eyebrow">
        {!shares || even ? "Per person" : "Exact split"}
      </BrText>
      {shares && !even ? (
        <BrText
          variant="h2"
          className="text-center"
          style={{
            fontSize: Math.min(tight ? 22 : 28, available / (9 * fontScale)),
            lineHeight: tight ? 26 : 34,
          }}
        >
          {splitSummary(shares).replace("  +  ", "\n")}
        </BrText>
      ) : (
        <BrText
          variant="h1"
          maxFontSizeMultiplier={1.12}
          style={{
            fontSize: resultSize,
            lineHeight: resultSize * 1.22,
            letterSpacing: -1.5,
          }}
        >
          {result}
        </BrText>
      )}
    </View>
  );

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: BR.paper }}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          onLayout={({ nativeEvent }) => setViewport(nativeEvent.layout.height)}
          contentContainerStyle={{
            width: "100%",
            maxWidth: wide ? undefined : 480,
            alignSelf: "center",
            flexGrow: 1,
            paddingBottom: tight ? 8 : 16,
            paddingTop: 8,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View className="flex-row items-center justify-between px-5">
            <BrIconButton
              name="ChevronLeft"
              onPress={close}
              accessibilityLabel="Back"
            />
            <BrText
              variant="h2"
              className="flex-1"
              style={{
                textAlign: wide ? "left" : "center",
                paddingLeft: wide ? 14 : 0,
              }}
            >
              Split a bill
            </BrText>
            {editing ? (
              <Pressable
                className="h-11 min-w-11 items-center justify-center"
                hitSlop={6}
                accessibilityRole="button"
                onPress={Keyboard.dismiss}
              >
                <BrText weight="bold" color={BR.orangeDeep}>
                  Done
                </BrText>
              </Pressable>
            ) : (
              <View className="w-11" />
            )}
          </View>
          <View
            style={{
              flexGrow: 1,
              flexDirection: wide ? "row" : "column",
              alignItems: "center",
              gap: wide ? gap : 0,
            }}
          >
            <View
              style={{
                width: wide ? left : "100%",
                flexGrow: wide ? 0 : 1,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 20,
                paddingVertical: editing ? 6 : 20,
              }}
            >
              <DeliReceipt
                compact={tight}
                style={{ width: "100%", maxWidth: 440 }}
              >
                <View
                  className="items-center gap-1"
                  style={{ paddingBottom: editing ? 6 : 16 }}
                >
                  <BrText variant="eyebrow">Bill total</BrText>
                  <TextInput
                    autoFocus
                    onFocus={() => setEditing(true)}
                    onBlur={() => setEditing(false)}
                    accessibilityLabel="Bill total"
                    keyboardType="decimal-pad"
                    value={amount ? `$${amount}` : ""}
                    placeholder="$0.00"
                    placeholderTextColor={BR.ink3}
                    selectionColor={BR.orange}
                    maxLength={11}
                    maxFontSizeMultiplier={1.1}
                    onChangeText={(text) => {
                      const next = priceInput(text);
                      if (next) setAmount(next.value);
                    }}
                    style={{
                      fontFamily: BR_FONT.serif,
                      fontSize: totalSize,
                      letterSpacing: -1.2,
                      color: BR.ink,
                      width: "100%",
                      textAlign: "center",
                      padding: 0,
                    }}
                  />
                  {error && <BrText color={BR.coralInk}>{error}</BrText>}
                </View>
                <DeliRule />
                <View
                  className="flex-row items-center gap-2"
                  style={{ paddingVertical: editing ? 5 : 16 }}
                >
                  <BrText variant="h3" className="flex-1">
                    People
                  </BrText>
                  <CountButton
                    plus={false}
                    disabled={people === 2}
                    change={() => setPeople((n) => n - 1)}
                  />
                  <BrText variant="h3" className="min-w-9 text-center">
                    {people}
                  </BrText>
                  <CountButton
                    plus
                    disabled={people === MAX_PEOPLE}
                    change={() => setPeople((n) => n + 1)}
                  />
                </View>
                {!wide && (
                  <>
                    <DeliRule />
                    {resultPanel}
                  </>
                )}
              </DeliReceipt>
            </View>
            <View
              style={{
                width: wide ? right : "100%",
                alignItems: "center",
                paddingHorizontal: 20,
              }}
            >
              <View style={{ width: "100%", maxWidth: 440 }}>
                {wide && (
                  <View style={{ marginBottom: editing ? 12 : 24 }}>
                    {resultPanel}
                  </View>
                )}
                <View
                  style={
                    tight && isLoggedIn
                      ? { flexDirection: "row", gap: 12, alignItems: "center" }
                      : undefined
                  }
                >
                  <BrButton
                    style={tight && isLoggedIn ? { flex: 1 } : undefined}
                    size={tight ? "md" : "lg"}
                    label={tight && isLoggedIn ? "Share" : "Share split"}
                    onPress={shareBill}
                    disabled={!shares}
                    rightSlot={<Icon name="Share" color={BR.ink} size={20} />}
                  />
                  {isLoggedIn && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={!shares}
                      className="min-h-14 items-center justify-center active:opacity-60"
                      onPress={() => {
                        Keyboard.dismiss();
                        setTracking(true);
                      }}
                    >
                      <BrText weight="bold" color={shares ? BR.ink : BR.ink3}>
                        {tight ? "Track payments" : "Track who owes me"}
                      </BrText>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {tracking && shares && isLoggedIn && (
        <TrackSplit
          total={total}
          shares={shares}
          close={() => setTracking(false)}
        />
      )}
    </SafeAreaView>
  );
}

function CountButton({
  plus,
  disabled,
  change,
}: {
  plus: boolean;
  disabled: boolean;
  change: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={plus ? "Add person" : "Remove person"}
      disabled={disabled}
      onPress={change}
      className="h-12 w-12 items-center justify-center rounded-full active:opacity-60"
      style={{
        backgroundColor: plus && !disabled ? BR.orange : BR.paper2,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Icon name={plus ? "Plus" : "Minus"} size={24} color={BR.ink} />
    </Pressable>
  );
}

function TrackSplit({
  total,
  shares,
  close,
}: {
  total: bigint;
  shares: bigint[];
  close: () => void;
}) {
  const friends = useQuery(api.friends.list);
  const [ids, setIds] = useState<Id<"users">[]>([]);
  const [guests, setGuests] = useState<string[]>([]);
  const [guestName, setGuestName] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const save = useMutation(api.orders.splitBillWithFriends);
  const needed = shares.length - 1;
  const selectedCount = ids.length + guests.length;
  const full = selectedCount === needed;
  const canSave =
    full && ids.every((id) => friends?.some((friend) => friend.id === id));
  const newGuest = guestName.trim();
  const duplicateGuest = guests.some(
    (guest) => guest.toLowerCase() === newGuest.toLowerCase(),
  );
  function addGuest() {
    if (!newGuest || duplicateGuest || full || saving) return;
    setGuests([...guests, newGuest]);
    setGuestName("");
  }
  async function submit() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const orderId = await save({
        total,
        name,
        friendIds: ids,
        guestNames: guests.length ? guests : undefined,
      });
      close();
      router.replace(`/(protected)/order/settlement?orderId=${orderId}`);
    } catch {
      setSaving(false);
      Alert.alert(
        "Couldn’t save this bill",
        "Check that everyone is still on your friends list and try again.",
      );
    }
  }
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!saving) close();
      }}
    >
      <DeliSheet>
        <KeyboardAvoidingView
          className="flex-1 gap-4 px-6 pt-5"
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View className="flex-row items-center justify-between">
            <BrText variant="h2" className="flex-1">
              Who was there?
            </BrText>
            <BrIconButton
              name="X"
              accessibilityLabel="Close"
              onPress={saving ? undefined : close}
            />
          </View>
          <FlatList
            className="flex-1"
            keyboardDismissMode="on-drag"
            ListHeaderComponent={
              <View className="gap-4 pb-3">
                <BrText>
                  You paid {formatCents(total)}. Your share is{" "}
                  {formatCents(shares[0])}.
                </BrText>
                <BrInput
                  placeholder="Bill name (optional)"
                  returnKeyType="done"
                  accessibilityLabel="Bill name"
                  value={name}
                  maxLength={60}
                  onChangeText={setName}
                  editable={!saving}
                />
                <BrText weight="bold">
                  {guestWebOrigin ? "People" : "Friends"} · {selectedCount} of{" "}
                  {needed} selected
                </BrText>
                {guestWebOrigin && !full && (
                  <View className="flex-row items-start gap-2">
                    <View className="flex-1">
                      <BrInput
                        placeholder="Add someone without the app"
                        accessibilityLabel="Guest name"
                        returnKeyType="done"
                        submitBehavior="submit"
                        autoCapitalize="words"
                        autoCorrect={false}
                        value={guestName}
                        maxLength={40}
                        onChangeText={setGuestName}
                        onSubmitEditing={addGuest}
                        editable={!saving}
                        errorMessage={
                          duplicateGuest
                            ? "Use a different name for each guest."
                            : null
                        }
                      />
                    </View>
                    <View className="h-[54px] justify-center">
                      <BrIconButton
                        name="Plus"
                        accessibilityLabel="Add guest"
                        onPress={addGuest}
                      />
                    </View>
                  </View>
                )}
                {guests.map((guest, index) => (
                  <View key={guest} className="flex-row items-center gap-3">
                    <BrAvatar name={guest} size={42} />
                    <View className="flex-1">
                      <BrText weight="semibold">{guest}</BrText>
                      <BrText variant="meta" color={BR.ink2}>
                        Guest
                      </BrText>
                    </View>
                    <BrText weight="bold">
                      {formatCents(shares[ids.length + index + 1])}
                    </BrText>
                    <BrIconButton
                      name="X"
                      accessibilityLabel={`Remove ${guest}`}
                      onPress={
                        saving
                          ? undefined
                          : () => setGuests(guests.filter((g) => g !== guest))
                      }
                    />
                  </View>
                ))}
              </View>
            }
            ListFooterComponent={
              <View className="py-3">
                <BrText color={BR.ink2}>
                  {guests.length > 0
                    ? "Save to get a private bill link for each guest. Friends see their balance in BiteRunr. No one is charged."
                    : !guestWebOrigin && friends && friends.length < needed
                      ? "You need more friends for this group. Go back to share the split instead."
                      : "Friends will see their balance in BiteRunr. No one is charged."}
                </BrText>
              </View>
            }
            data={friends ?? []}
            keyExtractor={(f) => f.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              friends ? (
                <BrText color={BR.ink2}>
                  {guestWebOrigin
                    ? "Add friends from Profile, or add guests by name above."
                    : "Add friends from Profile to track payments, or go back and share the split."}
                </BrText>
              ) : (
                <ActivityIndicator color={BR.orange} />
              )
            }
            renderItem={({ item }) => {
              const index = ids.indexOf(item.id);
              const selected = index !== -1;
              const fullName = `${item.firstName} ${item.lastName}`.trim();
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  disabled={saving || (!selected && full)}
                  onPress={() =>
                    setIds(
                      selected
                        ? ids.filter((id) => id !== item.id)
                        : [...ids, item.id],
                    )
                  }
                  className="flex-row items-center gap-3 py-3"
                >
                  <BrAvatar
                    name={fullName}
                    avatarUrl={item.avatarUrl}
                    size={42}
                  />
                  <BrText weight="semibold" className="flex-1">
                    {fullName}
                  </BrText>
                  {selected && (
                    <BrText weight="bold">
                      {formatCents(shares[index + 1])}
                    </BrText>
                  )}
                  <Icon
                    name={selected ? "CircleCheck" : "Circle"}
                    size={24}
                    color={selected ? BR.orangeDeep : BR.line2}
                  />
                </Pressable>
              );
            }}
          />
          <BrButton
            size="lg"
            label="Save shared bill"
            style={{ marginBottom: 16 }}
            disabled={!canSave}
            loading={saving}
            onPress={submit}
          />
        </KeyboardAvoidingView>
      </DeliSheet>
    </Modal>
  );
}
