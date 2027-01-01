import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View, Pressable } from "react-native";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import { BrAvatar, BrButton, BrText } from "@/components/br";
import {
  Balance,
  BillReceipt,
  SplitHeader,
  AmountRow,
  BillScreen,
  isPaid,
} from "@/components/settlement-layout";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@/lib/money";
import { reorderParams } from "@/lib/run-flow";

export default function CompletedOrder() {
  const { orderId } = useLocalSearchParams<{ orderId: Id<"orders"> }>();
  const [expanded, setExpanded] = useState<string | null>(null);
  const data = useQuery(
    api.orders.getCompletedOrderDetails,
    orderId ? { orderId } : "skip",
  );
  const user = useQuery(api.users.getCurrentUser);
  if (!orderId || !data)
    return (
      <BillScreen
        title="Past order"
        loading
        unavailable={!orderId || data === null}
      />
    );

  const date = new Date(data.order.createdAt).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const equal = data.locations.some(
    (location) => location.name === "Equal split",
  );
  const owes = data.participants.filter(
    (person) =>
      !person.isCreator &&
      person.amountOwed > 0 &&
      !isPaid(person.settlementStatus),
  );
  const due = data.isCreator
    ? owes.length > 0
    : owes.some((person) => person.userId === user?._id);
  const orderAgain = () => {
    if (!user) return;
    router.push({
      pathname: "/order/create",
      params: reorderParams(
        {
          name: data.order.name,
          orderLocations: data.locations,
          orderUsers: data.participants,
        },
        user._id,
      ),
    });
  };

  return (
    <BillScreen title={date}>
      <BillReceipt>
        <Balance amount={data.stats.totalAmount} label={data.order.name}>
          <BrText color={owes.length ? BR.ink3 : BR.mintInk} weight="semibold">
            {owes.length
              ? owes.length +
                (owes.length === 1 ? " payment due" : " payments due")
              : "All settled"}
          </BrText>
        </Balance>
        <SplitHeader>
          {!equal && user && (
            <Pressable
              accessibilityRole="button"
              className="min-h-11 flex-row items-center gap-1.5"
              onPress={orderAgain}
            >
              <Icon name="RotateCcw" color={BR.orangeDeep} size={16} />
              <BrText weight="bold" color={BR.orangeDeep}>
                Order again
              </BrText>
            </Pressable>
          )}
        </SplitHeader>
        {data.participants.map((person) => {
          const name =
            `${person.firstName} ${person.lastName}`.trim() || "Member";
          const open = expanded === person.orderUserId;
          const settled = isPaid(person.settlementStatus);
          const detail = !equal && person.items.length > 0;
          const status = person.isCreator
            ? "Paid the bill"
            : person.amountOwed === 0
              ? "No balance"
              : settled
                ? person.settlementStatus === "settled_in_person"
                  ? "Paid in cash"
                  : "Paid by card"
                : person.settlementStatus === "claimed"
                  ? "Payment pending"
                  : "Unpaid";
          return (
            <View
              key={person.orderUserId}
              className="border-b"
              style={{ borderBottomColor: BR.line }}
            >
              <Pressable
                disabled={!detail}
                accessibilityRole={detail ? "button" : undefined}
                accessibilityState={detail ? { expanded: open } : undefined}
                onPress={() => setExpanded(open ? null : person.orderUserId)}
                className="flex-row items-center gap-2.5 py-4"
              >
                <BrAvatar name={name} avatarUrl={person.avatarUrl} size={38} />
                <View className="flex-1">
                  <BrText weight="bold">
                    {person.userId === user?._id ? "You" : name}
                  </BrText>
                  <BrText
                    variant="meta"
                    color={settled && !person.isCreator ? BR.mintInk : BR.ink3}
                  >
                    {status}
                  </BrText>
                </View>
                <BrText weight="bold" style={{ fontVariant: ["tabular-nums"] }}>
                  {formatCents(person.amountOwed)}
                </BrText>
                {detail && (
                  <Icon
                    name={open ? "ChevronUp" : "ChevronDown"}
                    color={BR.ink3}
                    size={17}
                  />
                )}
              </Pressable>
              {open && detail && (
                <View className="pb-4">
                  {person.items.map((item) => (
                    <AmountRow
                      key={item.id}
                      label={
                        data.locations.length > 1
                          ? `${item.text} · ${item.locationName}`
                          : item.text
                      }
                      amount={item.priceInCents}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </BillReceipt>
      {due && (
        <View className="px-6 pb-3 pt-2">
          <BrButton
            label={data.isCreator ? "Manage payments" : "Settle up"}
            size="lg"
            onPress={() =>
              router.push({
                pathname: data.isCreator
                  ? "/order/settlement"
                  : "/order/my-settlement",
                params: { orderId },
              })
            }
          />
        </View>
      )}
    </BillScreen>
  );
}
