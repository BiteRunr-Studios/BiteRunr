import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { router } from "expo-router";
import { DeliPage } from "@/components/br/page";
import { useDeliLayout } from "@/lib/hooks/use-deli-layout";
import { api } from "@/convex/_generated/api";
import Icon from "@/components/common/icon";
import { ErrorBoundary } from "@/components/common/error-boundary";
import {
  BrButton,
  BrText,
  DeliCheck,
  DeliWordmark,
  SandwichRunr,
} from "@/components/br";
import { useAuth } from "@/lib/convex-auth-context";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@/lib/money";

type Order = FunctionReturnType<typeof api.orders.getActiveOrders>[number];
type Debt = FunctionReturnType<typeof api.orders.getOutstandingDebts>[number];
type Balance = {
  orderId: string;
  orderName: string;
  amountOwed: number;
  collecting?: boolean;
};
type Row = { order: Order } | { balance: Balance };

function byOrder(debts: Debt[]): Balance[] {
  const totals = new Map<string, Balance>();
  for (const { orderId, orderName, amountOwed } of debts) {
    const current = totals.get(orderId);
    if (current) current.amountOwed += amountOwed;
    else
      totals.set(orderId, { orderId, orderName, amountOwed, collecting: true });
  }
  return Array.from(totals.values());
}

function ActiveOrder({ order }: { order: Order }) {
  const people = order.orderUsers;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/order/${order.id}`)}
      className="flex-row items-center gap-3 py-4 active:opacity-60"
    >
      <View
        className="h-12 w-12 items-center justify-center rounded-xl"
        style={{ backgroundColor: BR.paper2 }}
      >
        <Icon name="Utensils" size={23} color={BR.ink} />
      </View>
      <View className="flex-1 gap-1">
        <BrText weight="bold" numberOfLines={2} style={{ fontSize: 18 }}>
          {order.name}
        </BrText>
        <BrText variant="meta">
          {order.paused ? "Picking up" : "Ordering"} · {people.length}{" "}
          {people.length === 1 ? "person" : "people"}
        </BrText>
      </View>
      <Icon name="ChevronRight" size={18} color={BR.ink3} />
    </Pressable>
  );
}

function BalanceRow({ balance }: { balance: Balance }) {
  const { orderId, orderName, amountOwed, collecting } = balance;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({
          pathname: collecting ? "/order/settlement" : "/order/my-settlement",
          params: { orderId },
        })
      }
      className="flex-row items-center gap-3 py-4 active:opacity-60"
    >
      <View
        className="h-12 w-12 items-center justify-center rounded-xl"
        style={{ backgroundColor: collecting ? BR.mintSoft : BR.paper2 }}
      >
        <Icon
          name={collecting ? "ArrowDownLeft" : "ArrowUpRight"}
          color={collecting ? BR.mintInk : BR.ink}
          size={20}
        />
      </View>
      <View className="flex-1 gap-0.5">
        <BrText weight="bold" style={{ fontSize: 18 }} numberOfLines={2}>
          {orderName}
        </BrText>
        <BrText variant="meta">{collecting ? "You’re owed" : "You owe"}</BrText>
      </View>
      <BrText variant="h3" color={collecting ? BR.mintInk : BR.ink}>
        {formatCents(amountOwed)}
      </BrText>
      {collecting ? (
        <Icon name="ChevronRight" size={18} color={BR.ink3} />
      ) : (
        <BrText weight="bold" color={BR.orangeDeep} className="underline">
          Pay
        </BrText>
      )}
    </Pressable>
  );
}

export default function HomeTab() {
  const { width, fontScale, wide, left, right, gap } = useDeliLayout();
  const { user } = useAuth();
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const greeting =
    firstName && firstName.length <= 10 ? `Hey, ${firstName}!` : "Hey there!";
  const compact = width < 365 || fontScale > 1.2;
  const active = useQuery(api.orders.getActiveOrders);
  const debts = useQuery(api.orders.getOutstandingDebts);
  const payments = useQuery(api.orders.getOutstandingPayments);
  // Once prices are in, lead straight to settlement instead of listing the same order twice.
  const balances = [...(payments ?? []), ...byOrder(debts ?? [])];
  const settling = new Set(balances.map((balance) => balance.orderId));
  const inProgress = (active ?? []).filter((order) => !settling.has(order.id));
  const rows: Row[] = [
    ...inProgress.map((order) => ({ order })),
    ...balances.map((balance) => ({ balance })),
  ];
  const loading = !active || !debts || !payments;

  const twoColumns = wide && rows.length > 0;
  const actions = (
    <View className="gap-3 pt-2">
      <DeliCheck />
      <View className="flex-row items-center gap-1">
        <BrText
          variant="h2"
          className="flex-1"
          style={{
            fontSize: compact || greeting.length > 11 ? 27 : 33,
            lineHeight: compact || greeting.length > 11 ? 31 : 36,
            letterSpacing: -1.6,
          }}
        >
          {greeting}
          {"\n"}Hungry?
        </BrText>
        {fontScale < 1.6 && (
          <SandwichRunr width={compact ? 107 : Math.min(154, width * 0.38)} />
        )}
      </View>
      <BrButton
        label="Split a bill"
        size="lg"
        rightSlot={<Icon name="ArrowRight" size={20} color={BR.ink} />}
        onPress={() => router.push("/split")}
      />
      <BrButton
        label="Start a group order"
        size="lg"
        variant="ghost"
        onPress={() => router.push("/order/create")}
      />
    </View>
  );
  return (
    <ErrorBoundary>
      <DeliPage vertical="top" maxWidth={twoColumns ? width : 620}>
        <View className="flex-row items-center justify-between gap-2 px-6 pb-2 pt-3">
          <DeliWordmark size={compact ? 29 : 34} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Join an order by code or QR"
            onPress={() => router.push("/join/new")}
            className="min-h-11 shrink flex-row items-center gap-2 active:opacity-60"
          >
            <Icon name="ScanLine" size={20} color={BR.ink} />
            <BrText weight="bold" className="shrink">
              Join order
            </BrText>
          </Pressable>
        </View>
        <View
          style={{
            flex: 1,
            flexDirection: twoColumns ? "row" : "column",
            gap: twoColumns ? gap : 0,
          }}
        >
          {twoColumns && (
            <ScrollView
              contentInsetAdjustmentBehavior="automatic"
              style={{ width: left, flexGrow: 0 }}
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingBottom: 24,
              }}
            >
              {actions}
            </ScrollView>
          )}
          <FlatList
            style={twoColumns ? { width: right, flexGrow: 0 } : undefined}
            data={rows}
            contentInsetAdjustmentBehavior="automatic"
            ItemSeparatorComponent={() => (
              <View style={{ height: 1, backgroundColor: BR.line }} />
            )}
            initialNumToRender={10}
            windowSize={5}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 24,
              paddingBottom: 24,
            }}
            keyExtractor={(item) =>
              "order" in item ? item.order.id : `bill-${item.balance.orderId}`
            }
            ListHeaderComponent={twoColumns ? null : actions}
            renderItem={({ item, index }) => (
              <View>
                {index === 0 && (
                  <BrText
                    variant="eyebrow"
                    accessibilityRole="header"
                    className="mb-1 mt-8"
                  >
                    At the table
                  </BrText>
                )}
                {"order" in item ? (
                  <ActiveOrder order={item.order} />
                ) : (
                  <BalanceRow balance={item.balance} />
                )}
              </View>
            )}
            ListFooterComponent={
              loading ? (
                <ActivityIndicator className="mt-8" color={BR.orange} />
              ) : null
            }
          />
        </View>
      </DeliPage>
    </ErrorBoundary>
  );
}
