import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Icon from "@/components/common/icon";
import { BR } from "@/lib/br-theme";
import {
  BrButton,
  BrSegment,
  BrText,
  DeliReceipt,
  DeliRule,
} from "@/components/br";
import { useReceiptScanning } from "@/hooks/useReceiptScanning";
import { useAiOrderSummary } from "@/hooks/useAiOrderSummary";
import { ReceiptConfirmationSheet } from "@/components/receipt-confirmation-sheet";
import { AmountRow, BillScreen } from "@/components/settlement-layout";
import { formatCents } from "@biterunr/shared/money";
import {
  groupOrderItemsByParticipant,
  materializeResolvedOrderItemTextGroups,
} from "@biterunr/shared/order-item-grouping";

export default function OrderSummary() {
  const { orderId } = useLocalSearchParams<{ orderId: Id<"orders"> }>();
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"item" | "person">("item");
  const summary = useQuery(
    api.orderItems.getOrderSummary,
    orderId ? { orderId } : "skip",
  );
  const { aiSummary } = useAiOrderSummary(orderId, summary);
  const stops =
    summary?.locationSummaries.filter((stop) => stop.lines.length > 0) ?? [];
  const current =
    stops.find((stop) => stop.orderLocationId === selected) ?? stops[0];
  const lines = current?.lines ?? [];
  const review = useReceiptScanning(
    current?.orderLocationId ?? null,
    orderId,
    lines,
  );
  const { state, reset, hasDraft, startScan } = review;
  const next = stops.find(
    (stop) =>
      stop !== current && stop.lines.some((line) => line.priceInCents === null),
  );
  const nextId = next?.orderLocationId;
  const complete =
    !!lines.length && lines.every((line) => line.priceInCents !== null);
  const scanning = state === "uploading" || state === "parsing";
  const editing = state === "confirming" || state === "saving";

  useEffect(() => {
    if (state !== "success") return;
    reset();
    if (nextId) setSelected(nextId);
    else router.push({ pathname: "/order/settlement", params: { orderId } });
  }, [state, reset, nextId, orderId]);

  if (!orderId || !summary)
    return (
      <BillScreen
        title="Pickup"
        loading
        unavailable={!orderId || summary === null}
      />
    );

  const grouped = aiSummary?.locations.find(
    (stop) => stop.orderLocationId === current?.orderLocationId,
  );
  const discard = () =>
    Alert.alert(
      "Discard prices?",
      "You’ll lose the unsaved prices for this stop.",
      [
        { text: "Keep editing", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => void review.clearDraft(),
        },
      ],
    );
  const enterPrices = () => review.startManualEntry(current.totalInCents);
  const canChoose = state === "idle" || state === "error";
  const canPrice = canChoose && review.ready;
  const goToSplit = () =>
    router.push({ pathname: "/order/settlement", params: { orderId } });

  return (
    <BillScreen title={summary.order.name}>
      {stops.length > 1 && (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-6 pb-3 pt-2"
          >
            {stops.map((stop) => {
              const active = stop === current;
              return (
                <Pressable
                  key={stop.orderLocationId}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={!canChoose}
                  onPress={() => setSelected(stop.orderLocationId)}
                  className="min-h-11 flex-row items-center gap-1.5 rounded-xl px-4"
                  style={{ backgroundColor: active ? BR.ink : BR.paper2 }}
                >
                  {stop.lines.every((line) => line.priceInCents !== null) && (
                    <Icon
                      name="Check"
                      size={15}
                      color={active ? BR.card : BR.mintInk}
                    />
                  )}
                  <BrText weight="semibold" color={active ? BR.card : BR.ink}>
                    {stop.locationName}
                  </BrText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
      <ScrollView
        key={current?.orderLocationId}
        className="flex-1"
        contentContainerClassName="px-5 pb-8 pt-4"
      >
        <DeliReceipt>
          <BrText variant="h2">Pickup list</BrText>
          {current ? (
            <>
              <BrText color={BR.ink3} className="mb-3">
                {current.locationName !== summary.order.name &&
                stops.length === 1
                  ? `${current.locationName} · `
                  : ""}
                {lines.length} {lines.length === 1 ? "item" : "items"}
              </BrText>
              <View className="mb-3">
                <BrSegment
                  value={view}
                  onChange={setView}
                  options={[
                    { value: "item", label: "By item" },
                    { value: "person", label: "By person" },
                  ]}
                />
              </View>
              {view === "person"
                ? groupOrderItemsByParticipant(lines).map((group) => (
                    <View key={group.key} className="mb-5">
                      <BrText
                        variant="eyebrow"
                        color={BR.ink}
                        className="mb-1 mt-3"
                      >
                        {group.displayName}
                      </BrText>
                      {group.items.map((line) => (
                        <AmountRow
                          key={line.id}
                          label={line.text}
                          amount={line.priceInCents}
                        />
                      ))}
                    </View>
                  ))
                : materializeResolvedOrderItemTextGroups(
                    lines,
                    grouped?.groups,
                  ).map((group) => (
                    <View
                      key={group.key}
                      className="flex-row items-center gap-3 border-t py-3"
                      style={{ borderTopColor: BR.line }}
                    >
                      <View
                        className="min-h-9 min-w-9 items-center justify-center rounded-lg px-1"
                        style={{ backgroundColor: BR.paper2 }}
                      >
                        <BrText variant="mono" weight="bold" color={BR.ink}>
                          {group.lineCount}×
                        </BrText>
                      </View>
                      <BrText
                        className="flex-1"
                        weight="semibold"
                        style={{ fontSize: 17, lineHeight: 22 }}
                      >
                        {group.displayName}
                      </BrText>
                      {group.subtotalInCents !== null && (
                        <BrText variant="mono" weight="bold">
                          {formatCents(group.subtotalInCents)}
                        </BrText>
                      )}
                    </View>
                  ))}
              {current.subtotalInCents !== null && (
                <View className="mt-1 gap-1">
                  <DeliRule />
                  {current.totalInCents !== null &&
                    current.totalInCents !== current.subtotalInCents && (
                      <>
                        <AmountRow
                          label="Items"
                          amount={current.subtotalInCents}
                        />
                        <AmountRow
                          label={
                            current.totalInCents < current.subtotalInCents
                              ? "Discount"
                              : "Tax and extras"
                          }
                          amount={
                            current.totalInCents - current.subtotalInCents
                          }
                        />
                      </>
                    )}
                  <AmountRow
                    strong
                    label={complete ? "Total" : "Priced so far"}
                    amount={current.totalInCents ?? current.subtotalInCents}
                  />
                </View>
              )}
            </>
          ) : (
            <BrText color={BR.ink3} className="mt-4">
              Add items to the order to start a split.
            </BrText>
          )}
        </DeliReceipt>
      </ScrollView>

      {current && (
        <View className="gap-2 px-6 pb-3 pt-2">
          {state === "error" && (
            <BrText color={BR.coralInk} className="text-center">
              {review.error}
            </BrText>
          )}
          {scanning ? (
            <View className="items-center gap-3 py-4">
              <ActivityIndicator color={BR.orange} />
              <BrText weight="bold">
                {state === "uploading"
                  ? "Uploading photo…"
                  : "Matching receipt to items…"}
              </BrText>
            </View>
          ) : hasDraft ? (
            <>
              <BrButton
                label={
                  review.manual ? "Continue pricing" : "Continue receipt review"
                }
                onPress={review.resumeDraft}
                size="lg"
              />
              <BrButton
                label="Discard prices"
                variant="danger"
                onPress={discard}
              />
            </>
          ) : complete ? (
            <>
              <BrButton
                label={next ? `Next · ${next.locationName}` : "See the split"}
                size="lg"
                onPress={
                  next ? () => setSelected(next.orderLocationId) : goToSplit
                }
              />
              <BrButton
                label="Edit prices"
                icon="Pencil"
                variant="ghost"
                disabled={!canPrice}
                onPress={enterPrices}
              />
            </>
          ) : (
            <>
              <BrText variant="meta" className="text-center">
                Got the food? Add the prices to split the bill.
              </BrText>
              <BrButton
                label="Scan receipt"
                size="lg"
                icon="Camera"
                onPress={() => void startScan("camera")}
                disabled={!canPrice}
              />
              <View className="flex-row gap-2">
                <BrButton
                  label="Use a photo"
                  icon="Image"
                  variant="ghost"
                  disabled={!canPrice}
                  onPress={() => void startScan("library")}
                  style={{ flex: 1 }}
                />
                <BrButton
                  label="Type prices"
                  icon="Pencil"
                  variant="ghost"
                  disabled={!canPrice}
                  onPress={enterPrices}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          )}
        </View>
      )}
      {editing && current && (
        <ReceiptConfirmationSheet
          review={review}
          lines={lines}
          location={current.locationName}
          nextStop={!!next}
        />
      )}
    </BillScreen>
  );
}
