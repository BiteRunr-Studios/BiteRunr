import { DeliPage } from "@/components/br/page";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  BrAvatar,
  BrButton,
  BrIconButton,
  BrText,
  DeliCheck,
} from "@/components/br";
import Icon from "@/components/common/icon";
import { OrderEditor } from "@/components/order/order-editor";
import { QRCodeModal } from "@/components/qr-code-modal";
import { primeAiOrderSummaryRequest } from "@/hooks/useAiOrderSummary";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@/lib/money";

type Order = NonNullable<FunctionReturnType<typeof api.orders.get>>;
type Member = Order["orderUsers"][number];

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/(protected)/(tabs)");
}

function Items({ member, multiStop }: { member: Member; multiStop: boolean }) {
  const items = useQuery(
    api.orderItems.listForOrderUser,
    member.itemCount ? { orderUserId: member.id } : "skip",
  );
  if (member.itemCount === 0) return <BrText color={BR.ink3}>No items</BrText>;
  if (!items) return <ActivityIndicator color={BR.orange} />;
  return (
    <View className="gap-2">
      {items.map((item, index) => (
        <View key={item.id}>
          {multiStop &&
            items[index - 1]?.orderLocationId !== item.orderLocationId && (
              <BrText className="mb-1 mt-1" color={BR.ink3} variant="eyebrow">
                {item.locationName}
              </BrText>
            )}
          <View className="flex-row items-start gap-3">
            <BrText className="flex-1">{item.text}</BrText>
            {item.priceInCents !== null && (
              <BrText variant="mono" weight="bold">
                {formatCents(item.priceInCents)}
              </BrText>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

export default function GroupOrder() {
  const { orderId } = useLocalSearchParams<{ orderId: Id<"orders"> }>();
  const data = useQuery(api.orders.get, orderId ? { orderId } : "skip");
  const currentUser = useQuery(api.users.getCurrentUser);
  const updateOrder = useMutation(api.orders.update);
  const setStatus = useMutation(api.orderUsers.setStatus);
  const transfer = useMutation(api.orders.transferRunner);
  const leave = useMutation(api.orderUsers.leaveOrder);
  const remove = useMutation(api.orderUsers.removeFromOrder);
  const summarize = useAction(api.orderItems.generateAiOrderSummary);
  const [short, setShort] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (orderId && (data === undefined || currentUser === undefined)) {
    return (
      <View
        className="flex-1 items-center justify-center"
        style={{ backgroundColor: BR.paper }}
      >
        <ActivityIndicator size="large" color={BR.orange} />
      </View>
    );
  }
  const me = data?.orderUsers.find(
    (member) => member.userId === currentUser?._id,
  );
  if (!data || !me || data.order.status === "cancelled") {
    return (
      <DeliPage>
        <View className="flex-1 justify-center gap-5 px-6">
          <BrText variant="h2">
            {data?.order.status === "cancelled"
              ? "Order cancelled"
              : "Order unavailable"}
          </BrText>
          <BrButton label="Go back" onPress={goBack} />
        </View>
      </DeliPage>
    );
  }
  const { order, orderLocations, orderUsers, completionStats } = data;
  if (order.status === "completed") {
    return <Redirect href={`/order/completed-order?orderId=${order.id}`} />;
  }
  const runner = me.isCreator;
  const open = !order.paused;
  const editing = open && me.status === "ordering";
  const others = orderUsers.filter((member) => member.id !== me.id);
  const multiStop = orderLocations.length > 1;
  const subtitle = orderLocations.map((location) => location.name).join(" · ");
  const canStart = runner && open && !editing && data.count > 0;
  const awaiting = others.filter(
    (member) => member.status === "ordering",
  ).length;

  async function perform(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert(
        "Couldn’t update this order",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function confirm(
    title: string,
    message: string,
    label: string,
    action: () => Promise<unknown>,
    destructive = false,
  ) {
    Alert.alert(title, message, [
      { text: "Go back", style: "cancel" },
      {
        text: label,
        style: destructive ? "destructive" : "default",
        onPress: () => void perform(action),
      },
    ]);
  }

  function exitOrder() {
    confirm(
      runner ? "Cancel this order?" : "Leave this order?",
      runner
        ? "This ends the order for everyone and can’t be undone."
        : "Your items will be removed from the group.",
      runner ? "Cancel order" : "Leave order",
      async () => {
        if (runner) await updateOrder({ orderId, status: "cancelled" });
        else await leave({ orderId });
        goBack();
      },
      true,
    );
  }

  function pickupList() {
    if (!order.hasPausedAiSummary) {
      // The pickup screen handles failures and offers a retry.
      void primeAiOrderSummaryRequest(summarize, orderId).catch(() => {});
    }
    router.push(`/order/summary?orderId=${orderId}`);
  }

  function startPickup() {
    async function start() {
      await updateOrder({ orderId, paused: true });
      pickupList();
    }
    if (completionStats.allDone) void perform(start);
    else
      confirm(
        "Start pickup early?",
        `${awaiting} ${awaiting === 1 ? "person is" : "people are"} still ordering. Starting pickup locks everyone’s items.`,
        "Start pickup",
        start,
      );
  }

  const compact = editing && short;
  return (
    <DeliPage>
      <View className="flex-row items-center gap-2 px-6 py-2">
        <BrIconButton
          name="ChevronLeft"
          accessibilityLabel="Back"
          onPress={goBack}
        />
        <View className="flex-1">
          {compact && (
            <BrText numberOfLines={1} weight="bold">
              {order.name}
            </BrText>
          )}
        </View>
        {runner && open && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Invite people"
            onPress={() => {
              Keyboard.dismiss();
              setSharing(true);
            }}
            className="min-h-11 flex-row items-center gap-2 px-3 active:opacity-60"
          >
            <Icon name="UserPlus" size={18} color={BR.ink} />
            <BrText weight="bold">Invite</BrText>
          </Pressable>
        )}
        {(runner || open) && (
          <BrIconButton
            name="Ellipsis"
            accessibilityLabel={runner ? "Cancel order" : "Leave order"}
            onPress={exitOrder}
          />
        )}
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          onLayout={({ nativeEvent }) =>
            setShort(nativeEvent.layout.height < 440)
          }
          contentContainerClassName="px-6 pb-6 pt-2"
          contentContainerStyle={{ gap: compact ? 8 : 20 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        >
          {!compact && (
            <View className="gap-2">
              <DeliCheck size={6} />
              <BrText variant="h1" className="mt-2">
                {order.name}
              </BrText>
              {subtitle &&
              subtitle !== order.name &&
              !(editing && multiStop) ? (
                <BrText color={BR.ink3}>{subtitle}</BrText>
              ) : null}
              {!!order.comments && (
                <BrText color={BR.ink2}>{order.comments}</BrText>
              )}
              {!open && (
                <BrText color={BR.orangeDeep} weight="bold">
                  {!runner && !data.priced
                    ? "Your share will appear after pickup."
                    : "Pickup in progress"}
                </BrText>
              )}
            </View>
          )}
          {editing ? (
            <OrderEditor
              compact={compact}
              key={me.id}
              orderId={orderId}
              orderUserId={me.id}
              locations={orderLocations}
              hasItems={me.itemCount > 0}
            />
          ) : (
            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <BrText variant="eyebrow" color={BR.ink}>
                  Your order
                </BrText>
                {open && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit my order"
                    disabled={busy}
                    className="min-h-11 flex-row items-center gap-1.5"
                    onPress={() =>
                      void perform(() =>
                        setStatus({ orderId, status: "ordering" }),
                      )
                    }
                  >
                    <Icon name="Pencil" size={15} color={BR.orangeDeep} />
                    <BrText weight="bold" color={BR.orangeDeep}>
                      Edit
                    </BrText>
                  </Pressable>
                )}
              </View>
              <Items member={me} multiStop={multiStop} />
            </View>
          )}

          {compact && !!order.comments && (
            <BrText color={BR.ink2}>{order.comments}</BrText>
          )}
          {others.length > 0 && (
            <View>
              <View className="mb-2 flex-row items-center justify-between">
                <BrText variant="eyebrow" color={BR.ink}>
                  Group
                </BrText>
                {open && (
                  <BrText color={BR.ink3}>
                    {completionStats.done} of {completionStats.total} ready
                  </BrText>
                )}
              </View>
              {others.map((member) => {
                const name =
                  [member.user?.firstName, member.user?.lastName]
                    .filter(Boolean)
                    .join(" ") || "Member";
                const done = member.status === "done";
                const manage = runner && open;
                const viewItems = member.itemCount > 0 && (done || !open);
                const canExpand = viewItems || manage;
                const visible = canExpand && expanded === member.id;
                return (
                  <View
                    key={member.id}
                    className="border-t"
                    style={{ borderTopColor: BR.line }}
                  >
                    <Pressable
                      accessibilityRole={canExpand ? "button" : undefined}
                      accessibilityState={{ expanded: visible }}
                      onPress={() => setExpanded(visible ? null : member.id)}
                      disabled={!canExpand}
                      className="min-h-16 flex-row items-center gap-3 py-2"
                    >
                      <BrAvatar
                        name={name}
                        avatarUrl={member.user?.avatarUrl}
                        size={40}
                      />
                      <View className="flex-1">
                        <BrText numberOfLines={1} weight="bold">
                          {name}
                        </BrText>
                        {member.isGuest && (
                          <BrText variant="meta">Web guest</BrText>
                        )}
                        {member.isCreator && (
                          <BrText variant="meta">Runner</BrText>
                        )}
                      </View>
                      {open && done && (
                        <Icon name="Check" size={16} color={BR.mintInk} />
                      )}
                      <BrText color={open && done ? BR.mintInk : BR.ink3}>
                        {open && !done
                          ? "Ordering"
                          : member.itemCount === 0
                            ? "No items"
                            : `${member.itemCount} ${member.itemCount === 1 ? "item" : "items"}`}
                      </BrText>
                      {canExpand && (
                        <Icon
                          name={visible ? "ChevronUp" : "ChevronDown"}
                          color={BR.ink3}
                          size={16}
                        />
                      )}
                    </Pressable>
                    {visible && (
                      <View className="gap-2 pb-2 pl-[52px]">
                        {viewItems && (
                          <Items member={member} multiStop={multiStop} />
                        )}
                        {manage && (
                          <View className="flex-row flex-wrap gap-6">
                            {!member.isGuest && (
                              <Pressable
                                disabled={busy}
                                accessibilityRole="button"
                                className="min-h-11 justify-center"
                                onPress={() =>
                                  confirm(
                                    `Make ${name} the runner?`,
                                    member.hasStripePaymentsEnabled
                                      ? "They’ll manage pickup and collect payments."
                                      : "They’ll manage pickup. The group will need to pay in person until they set up card payments.",
                                    "Transfer",
                                    () =>
                                      transfer({
                                        orderId,
                                        newCreatorId: member.userId,
                                      }),
                                  )
                                }
                              >
                                <BrText weight="bold" color={BR.orangeDeep}>
                                  Make runner
                                </BrText>
                              </Pressable>
                            )}
                            <Pressable
                              disabled={busy}
                              accessibilityRole="button"
                              className="min-h-11 justify-center"
                              onPress={() =>
                                confirm(
                                  `Remove ${name}?`,
                                  "Their items will be removed from this order.",
                                  "Remove",
                                  () =>
                                    remove({
                                      orderId,
                                      targetUserId: member.userId,
                                    }),
                                  true,
                                )
                              }
                            >
                              <BrText weight="bold" color={BR.coralInk}>
                                Remove
                              </BrText>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
          {!others.length && runner && open && !editing && !me.itemCount && (
            <BrText color={BR.ink2}>
              Invite people or edit your order to add the first item.
            </BrText>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {(canStart || (!open && (runner || data.priced))) && (
        <View className="px-6 py-3">
          {canStart ? (
            <BrButton
              size="lg"
              label={
                completionStats.allDone ? "Start pickup" : "Start pickup early"
              }
              variant={completionStats.allDone ? "primary" : "ghost"}
              loading={busy}
              onPress={startPickup}
            />
          ) : runner ? (
            <BrButton size="lg" label="View pickup list" onPress={pickupList} />
          ) : (
            <BrButton
              size="lg"
              label="View my share"
              onPress={() =>
                router.push(`/order/my-settlement?orderId=${orderId}`)
              }
            />
          )}
        </View>
      )}
      {runner && open && sharing && (
        <QRCodeModal
          visible
          orderId={orderId}
          orderName={order.name}
          onClose={() => setSharing(false)}
        />
      )}
    </DeliPage>
  );
}
