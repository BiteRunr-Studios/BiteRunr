import { DeliPage } from "@/components/br/page";
import { Fragment, useState } from "react";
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
  BrChip,
  BrIconButton,
  BrText,
  DeliBack,
  DeliReceipt,
  DeliRule,
  TicketAction,
  TicketSheet,
} from "@/components/br";
import Icon from "@/components/common/icon";
import { OrderEditor } from "@/components/order/order-editor";
import { QRCodeModal } from "@/components/qr-code-modal";
import { primeAiOrderSummaryRequest } from "@/hooks/useAiOrderSummary";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@biterunr/shared/money";
import { orderStatus, type OrderStatus } from "@/lib/order-status";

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
  if (member.itemCount === 0)
    return <BrText color={BR.ink3}>Nothing added</BrText>;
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

function displayName(member: Member) {
  return (
    [member.user?.firstName, member.user?.lastName].filter(Boolean).join(" ") ||
    "Member"
  );
}

const STAGES = [
  ["order", "Order"],
  ["pickup", "Pick up"],
  ["split", "Split"],
] as const;

// Numbered like deli tickets: done, now serving, up next.
function Progress({ stage }: { stage: OrderStatus["stage"] }) {
  const current = STAGES.findIndex(([key]) => key === stage);
  return (
    <View
      accessible
      accessibilityLabel={`Step ${current + 1} of 3, ${STAGES[current][1]}`}
      className="flex-row items-center gap-2"
    >
      {STAGES.map(([key, label], index) => {
        const now = index === current;
        const done = index < current;
        return (
          <Fragment key={key}>
            {index > 0 && (
              <View className="min-w-2 flex-1">
                <DeliRule />
              </View>
            )}
            <View className="shrink flex-row items-center gap-1.5">
              <View
                className="h-6 w-6 items-center justify-center rounded-full"
                style={{
                  backgroundColor: now
                    ? BR.orange
                    : done
                      ? BR.ink
                      : "transparent",
                  borderWidth: 1.5,
                  borderColor: now || done ? BR.ink : BR.line2,
                }}
              >
                {done ? (
                  <Icon name="Check" size={13} color={BR.paper} />
                ) : (
                  <BrText
                    variant="mono"
                    weight="bold"
                    maxFontSizeMultiplier={1}
                    color={now ? BR.ink : BR.ink3}
                    style={{ fontSize: 12 }}
                  >
                    {index + 1}
                  </BrText>
                )}
              </View>
              <BrText
                variant="meta"
                numberOfLines={1}
                className="shrink"
                weight={now ? "bold" : "medium"}
                color={now ? BR.ink : BR.ink3}
              >
                {label}
              </BrText>
            </View>
          </Fragment>
        );
      })}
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
  const [openId, setOpenId] = useState<string | null>(null);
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
  const members = [me, ...others];
  const picked = others.find((member) => member.id === openId);
  const pickedName = picked ? displayName(picked) : "";
  const creator = orderUsers.find((member) => member.isCreator);
  const status = orderStatus({
    runner,
    runnerName: creator?.user?.firstName || "the runner",
    open,
    priced: data.priced,
    itemCount: runner ? data.count : me.itemCount,
    others: others.map((member) => ({
      name: member.user?.firstName || displayName(member),
      ready: member.status === "done",
    })),
  });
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
        <DeliBack />
        <View className="flex-1">
          {compact && (
            <BrText numberOfLines={1} weight="bold">
              {order.name}
            </BrText>
          )}
        </View>
        {runner && open && (
          <BrButton
            size="sm"
            variant="plain"
            icon="UserPlus"
            label="Invite"
            accessibilityLabel="Invite people"
            style={{ marginRight: 10 }}
            onPress={() => {
              Keyboard.dismiss();
              setSharing(true);
            }}
          />
        )}
        {(runner || open) && (
          <BrIconButton
            name={runner ? "Trash2" : "LogOut"}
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
            <DeliReceipt>
              <View className="gap-4">
                <View className="gap-1">
                  <BrText variant="h1">{order.name}</BrText>
                  {subtitle &&
                  subtitle !== order.name &&
                  !(editing && multiStop) ? (
                    <BrText color={BR.ink3}>{subtitle}</BrText>
                  ) : null}
                  {!!order.comments && (
                    <BrText color={BR.ink2}>“{order.comments}”</BrText>
                  )}
                </View>
                <Progress stage={status.stage} />
                {!editing && (
                  <>
                    <DeliRule />
                    <View className="gap-1">
                      <BrText variant="h3">{status.title}</BrText>
                      <BrText color={BR.ink2}>{status.detail}</BrText>
                    </View>
                  </>
                )}
              </View>
            </DeliReceipt>
          )}
          {!editing && (
            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <BrText variant="eyebrow" color={BR.ink}>
                  Your order
                </BrText>
                {open && (
                  <BrButton
                    size="sm"
                    variant="plain"
                    icon={me.itemCount ? "Pencil" : "Plus"}
                    label={me.itemCount ? "Edit items" : "Add items"}
                    disabled={busy}
                    onPress={() =>
                      void perform(() =>
                        setStatus({ orderId, status: "ordering" }),
                      )
                    }
                  />
                )}
              </View>
              <Items member={me} multiStop={multiStop} />
            </View>
          )}
          {/* Stays mounted when pickup starts so unsent items aren’t lost. */}
          {me.status === "ordering" && (
            <OrderEditor
              compact={compact}
              key={me.id}
              orderId={orderId}
              orderUserId={me.id}
              locations={orderLocations}
              hasItems={me.itemCount > 0}
              locked={!open}
            />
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
              {members.map((member) => {
                const isMe = member.id === me.id;
                const name = displayName(member);
                const done = member.status === "done";
                const manage = runner && open && !isMe;
                const viewItems =
                  !isMe && member.itemCount > 0 && (done || !open);
                const canOpen = viewItems || manage;
                const about = [
                  member.isCreator && "Runner",
                  member.isGuest && "Web guest",
                  (done || !open) &&
                    (member.itemCount
                      ? `${member.itemCount} ${member.itemCount === 1 ? "item" : "items"}`
                      : "Nothing added"),
                ].filter(Boolean);
                return (
                  <View
                    key={member.id}
                    className="border-t"
                    style={{ borderTopColor: BR.line }}
                  >
                    <Pressable
                      accessibilityRole={canOpen ? "button" : undefined}
                      onPress={() => setOpenId(member.id)}
                      disabled={!canOpen}
                      className="min-h-16 flex-row items-center gap-3 py-2"
                    >
                      <BrAvatar
                        name={name}
                        avatarUrl={member.user?.avatarUrl}
                        size={40}
                      />
                      <View className="flex-1">
                        <BrText numberOfLines={1} weight="bold">
                          {isMe ? "You" : name}
                        </BrText>
                        {about.length > 0 && (
                          <BrText variant="meta">{about.join(" · ")}</BrText>
                        )}
                      </View>
                      {open && (
                        <BrChip
                          color={done ? "mint" : "yolk"}
                          style={{ alignSelf: "center" }}
                        >
                          {done ? "Ready" : "Choosing"}
                        </BrChip>
                      )}
                      {canOpen && (
                        <Icon name="ChevronRight" color={BR.ink3} size={18} />
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {((runner && open && !editing) || (!open && (runner || data.priced))) && (
        <View className="px-6 py-3">
          {open ? (
            <BrButton
              size="lg"
              label={
                completionStats.allDone ? "Start pickup" : "Start pickup early"
              }
              variant={completionStats.allDone ? "primary" : "ghost"}
              disabled={!canStart}
              loading={busy}
              onPress={startPickup}
            />
          ) : runner ? (
            <BrButton size="lg" label="Open pickup list" onPress={pickupList} />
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
      {picked && (
        <TicketSheet
          avatar={
            <BrAvatar
              name={pickedName}
              avatarUrl={picked.user?.avatarUrl}
              size={48}
            />
          }
          title={pickedName}
          subtitle={
            !open
              ? undefined
              : picked.status === "done"
                ? "Ready"
                : "Still choosing"
          }
          onClose={() => setOpenId(null)}
        >
          {(!open || picked.status === "done") && (
            <View className="pb-4">
              <Items member={picked} multiStop={multiStop} />
            </View>
          )}
          {runner && open && !picked.isGuest && (
            <TicketAction
              icon="ShoppingBag"
              title="Make them the runner"
              disabled={busy}
              onPress={() =>
                confirm(
                  `Make ${pickedName} the runner?`,
                  picked.hasStripePaymentsEnabled
                    ? "They’ll manage pickup and collect payments."
                    : "They’ll manage pickup. The group will need to pay in person until they set up card payments.",
                  "Make runner",
                  async () => {
                    await transfer({ orderId, newCreatorId: picked.userId });
                    setOpenId(null);
                  },
                )
              }
            />
          )}
          {runner && open && (
            <TicketAction
              destructive
              icon="UserMinus"
              title="Remove from order"
              disabled={busy}
              onPress={() =>
                confirm(
                  `Remove ${pickedName}?`,
                  "Their items will be removed from this order.",
                  "Remove",
                  async () => {
                    await remove({ orderId, targetUserId: picked.userId });
                    setOpenId(null);
                  },
                  true,
                )
              }
            />
          )}
        </TicketSheet>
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
