import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { useQuery, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { getRandomBytesAsync } from "expo-crypto";
import { guestWebOrigin } from "@/lib/invite-links";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  BrText,
  BrButton,
  BrAvatar,
  BrChip,
  TicketAction,
  TicketSheet,
} from "@/components/br";
import Icon from "@/components/common/icon";
import {
  Balance,
  BillReceipt,
  SplitHeader,
  BillScreen,
  isPaid,
} from "@/components/settlement-layout";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@/lib/money";

type Member = NonNullable<
  FunctionReturnType<typeof api.payments.getOrderPaymentStatus>
>["members"][number];

function fullName(member: Member) {
  return `${member.firstName} ${member.lastName}`.trim() || member.email;
}

function isPending(member: Member) {
  return (
    !isPaid(member.settlementStatus) &&
    (member.stripePayment?.status === "pending" ||
      member.settlementStatus === "claimed")
  );
}

function canRecordCash(member: Member) {
  return !isPaid(member.settlementStatus) && !isPending(member);
}

function canShare(member: Member) {
  return (
    member.isGuest &&
    member.settlementStatus === "unpaid" &&
    guestWebOrigin !== null
  );
}

const home = () => router.dismissTo("/(protected)/(tabs)");

export default function Settlement() {
  const { orderId } = useLocalSearchParams<{ orderId: Id<"orders"> }>();
  const [busy, setBusy] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const bill = useQuery(
    api.payments.getOrderPaymentStatus,
    orderId ? { orderId } : "skip",
  );
  const markCash = useMutation(api.payments.markSettledInPerson);
  const remind = useMutation(api.payments.nudgeUnsettledMembers);
  const update = useMutation(api.orders.update);
  const createBillLink = useMutation(api.guests.shareBill);
  if (!bill || !orderId)
    return (
      <BillScreen
        title="Payments"
        loading
        unavailable={!orderId || bill === null}
      />
    );

  const paying = bill.members.filter((m) => !m.isCreator && m.amountOwed > 0);
  const waiting = paying.filter((m) => !isPaid(m.settlementStatus));
  // Guests have no app to notify; they get a private link instead.
  const remindable = waiting.filter(
    (m) => !m.isGuest && m.settlementStatus === "unpaid",
  ).length;
  const received = paying.filter((m) => isPaid(m.settlementStatus));
  const outstanding = waiting.reduce(
    (sum, m) => sum + BigInt(m.amountOwed),
    0n,
  );
  const paid = received.reduce((sum, m) => sum + BigInt(m.amountOwed), 0n);
  const ownShare = bill.members.find((m) => m.isCreator)?.amountOwed ?? 0n;
  const picked = waiting.find((m) => m.orderUserId === openId);
  const isClosed = bill.orderStatus === "completed";
  const count = waiting.length + (waiting.length === 1 ? " person" : " people");

  const perform = async (
    key: string,
    action: () => Promise<void>,
    failureTitle = "Couldn’t update payments",
  ) => {
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } catch (error) {
      Alert.alert(
        failureTitle,
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };
  const finish = () =>
    perform("finish", async () => {
      await update({ orderId, status: "completed" });
      home();
    });
  const confirmFinish = () => {
    if (!waiting.length) return void finish();
    Alert.alert(
      "Finish with payments due?",
      formatCents(outstanding) +
        " is still due from " +
        count +
        ". You can keep tracking these payments from Home.",
      [
        { text: "Keep open", style: "cancel" },
        { text: "Finish order", onPress: finish },
      ],
    );
  };
  const confirmCash = (m: Member) =>
    Alert.alert(
      "Record cash payment?",
      "Confirm you received " +
        formatCents(m.amountOwed) +
        " from " +
        fullName(m) +
        " in person.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Record payment",
          onPress: () =>
            perform(m.orderUserId, async () => {
              await markCash({ orderId, orderUserId: m.orderUserId });
            }),
        },
      ],
    );
  const shareBill = (m: Member) =>
    perform(
      `share:${m.orderUserId}`,
      async () => {
        const token = Array.from(await getRandomBytesAsync(32), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        await createBillLink({ orderUserId: m.orderUserId, token });
        // The fragment keeps this private token out of web server logs.
        await Share.share({
          message: `Your share of ${bill.orderName} is ${formatCents(m.amountOwed)}.\n${guestWebOrigin}/bill#${token}`,
        });
      },
      "Couldn’t share this bill",
    );
  const sendReminders = () =>
    perform("remind", async () => {
      const { nudgedCount } = await remind({ orderId });
      Alert.alert(
        nudgedCount ? "Reminders sent" : "No payments due",
        nudgedCount
          ? "Sent " +
              nudgedCount +
              (nudgedCount === 1 ? " reminder." : " reminders.")
          : "Everyone has paid.",
      );
    });

  return (
    <BillScreen
      title={bill.orderName}
      action={
        !isClosed ? (
          <BrButton
            size="sm"
            variant="soft"
            icon="Receipt"
            label="Prices"
            accessibilityLabel="Review pickup and prices"
            onPress={() =>
              router.navigate({
                pathname: "/order/summary",
                params: { orderId },
              })
            }
          />
        ) : undefined
      }
    >
      <BillReceipt>
        <Balance
          amount={waiting.length ? outstanding : paid}
          label={waiting.length ? "Still owed to you" : "Collected"}
        >
          <BrText
            color={waiting.length ? BR.ink3 : BR.mintInk}
            weight="semibold"
          >
            {waiting.length
              ? formatCents(paid) +
                " collected of " +
                formatCents(paid + outstanding)
              : "All settled"}
          </BrText>
        </Balance>
        <SplitHeader>
          {remindable > 0 && (
            <BrButton
              size="sm"
              variant="plain"
              icon="Bell"
              label={remindable === 1 ? "Send reminder" : "Remind everyone"}
              loading={busy === "remind"}
              disabled={!!busy}
              onPress={sendReminders}
            />
          )}
        </SplitHeader>
        {waiting.some((m) => canRecordCash(m) || canShare(m)) && (
          <BrText variant="meta" className="pb-1 pt-1">
            Tap a name to record cash
            {waiting.some(canShare) ? " or send a bill" : ""}.
          </BrText>
        )}
        {[...waiting, ...received].map((m) => {
          const settled = isPaid(m.settlementStatus);
          const pending = isPending(m);
          const canOpen = canRecordCash(m) || canShare(m);
          return (
            <Pressable
              key={m.orderUserId}
              accessibilityRole={canOpen ? "button" : undefined}
              disabled={!canOpen}
              onPress={() => setOpenId(m.orderUserId)}
              className="flex-row items-center gap-2.5 border-b py-3 active:opacity-60"
              style={{ borderBottomColor: BR.line }}
            >
              <BrAvatar size={38} name={fullName(m)} avatarUrl={m.avatarUrl} />
              <View className="flex-1 gap-1">
                <BrText weight="bold">{fullName(m)}</BrText>
                <BrChip color={settled ? "mint" : pending ? "orange" : "yolk"}>
                  {settled
                    ? m.settlementStatus === "settled_in_person"
                      ? "Paid in cash"
                      : "Paid by card"
                    : pending
                      ? "Card payment pending"
                      : "Not paid yet"}
                </BrChip>
              </View>
              <BrText
                weight="bold"
                style={{ fontVariant: ["tabular-nums"] }}
                color={settled ? BR.ink3 : BR.ink}
              >
                {formatCents(m.amountOwed)}
              </BrText>
              {canOpen && (
                <Icon name="ChevronRight" size={18} color={BR.ink3} />
              )}
            </Pressable>
          );
        })}
        <View className="flex-row justify-between gap-3 pt-4 pb-1">
          <BrText color={BR.ink3}>Your share</BrText>
          <BrText weight="semibold">{formatCents(ownShare)}</BrText>
        </View>
      </BillReceipt>
      <View className="px-6 pb-3 pt-2">
        <BrButton
          size="lg"
          label={isClosed ? "Done" : "Finish order"}
          loading={busy === "finish"}
          disabled={!!busy && busy !== "finish"}
          onPress={isClosed ? home : confirmFinish}
        />
      </View>
      {picked && (
        <TicketSheet
          avatar={
            <BrAvatar
              size={48}
              name={fullName(picked)}
              avatarUrl={picked.avatarUrl}
            />
          }
          title={fullName(picked)}
          subtitle={`Owes you ${formatCents(picked.amountOwed)}`}
          onClose={() => setOpenId(null)}
        >
          {canRecordCash(picked) && (
            <TicketAction
              icon="Banknote"
              title="They paid in cash"
              detail="Marks their share as paid."
              loading={busy === picked.orderUserId}
              disabled={!!busy}
              onPress={() => confirmCash(picked)}
            />
          )}
          {canShare(picked) && (
            <TicketAction
              icon="Share"
              title="Send their bill"
              detail="Shares a private link to what they owe."
              loading={busy === `share:${picked.orderUserId}`}
              disabled={!!busy}
              onPress={() => shareBill(picked)}
            />
          )}
        </TicketSheet>
      )}
    </BillScreen>
  );
}
