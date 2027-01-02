import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { DeliPage } from "@/components/br/page";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { router } from "expo-router";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { BrButton, BrText, DeliCheck, SandwichRunr } from "@/components/br";
import { ErrorBoundary } from "@/components/common/error-boundary";
import Icon from "@/components/common/icon";
import { formatCents } from "@biterunr/shared/money";
import { BR } from "@/lib/br-theme";

const date = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const PAGE_SIZE = 24;

export default function HistoryTab() {
  // Native tabs mount eagerly. Keep loaded pages when switching tabs.
  const focused = useIsFocused();
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (focused) setVisited(true);
  }, [focused]);
  if (!focused && !visited) return null;
  return (
    <ErrorBoundary>
      <HistoryList />
    </ErrorBoundary>
  );
}

function HistoryList() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.orders.history,
    {},
    { initialNumItems: PAGE_SIZE },
  );
  const empty = !results.length && status === "Exhausted";
  return (
    <DeliPage vertical="top">
      <View className="px-6 pt-4 pb-4">
        <BrText variant="h1" className="mb-4">
          History
        </BrText>
        <DeliCheck />
        {results.length > 0 && (
          <BrText className="mt-5" variant="eyebrow" color={BR.ink2}>
            Your share of each bill
          </BrText>
        )}
      </View>
      <FlatList
        data={results}
        keyExtractor={(bill) => bill.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="grow px-6"
        contentContainerStyle={{ paddingBottom: 24 }}
        onEndReached={() => {
          if (status === "CanLoadMore") loadMore(PAGE_SIZE);
        }}
        onEndReachedThreshold={0.35}
        ListEmptyComponent={
          empty ? (
            <View className="grow items-center justify-center gap-4 px-2">
              <SandwichRunr width={158} />
              <BrText variant="h2">No bills yet</BrText>
              <BrText className="text-center" color={BR.ink2}>
                Saved splits and completed group orders will show up here.
              </BrText>
              <BrButton
                label="Split a bill"
                onPress={() => router.push("/split")}
                style={{ marginTop: 8 }}
              />
            </View>
          ) : null
        }
        ListFooterComponent={
          status === "CanLoadMore" ? (
            <BrButton
              label="Earlier bills"
              variant="ghost"
              onPress={() => loadMore(PAGE_SIZE)}
            />
          ) : status !== "Exhausted" ? (
            <ActivityIndicator color={BR.orange} />
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            className="flex-row items-center gap-3 border-b py-5 active:opacity-60"
            style={{ borderBottomColor: BR.line2 }}
            onPress={() =>
              router.push(
                item.unpaid
                  ? `/order/my-settlement?orderId=${item.id}`
                  : `/order/completed-order?orderId=${item.id}`,
              )
            }
          >
            <View className="flex-1 gap-1">
              <BrText variant="h3" numberOfLines={1}>
                {item.name}
              </BrText>
              <BrText variant="meta">{date.format(item.createdAt)}</BrText>
            </View>
            <View className="items-end">
              <BrText variant="h3">{formatCents(item.amount)}</BrText>
              {item.unpaid && (
                <BrText variant="meta" weight="bold" color={BR.orangeDeep}>
                  To pay
                </BrText>
              )}
            </View>
            <Icon name="ChevronRight" size={16} color={BR.ink3} />
          </Pressable>
        )}
      />
    </DeliPage>
  );
}
