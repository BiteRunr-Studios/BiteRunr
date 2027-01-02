import { DeliSheet } from "@/components/br/page";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { BrButton, BrText, DeliReceipt, DeliRule } from "@/components/br";
import Icon from "@/components/common/icon";
import type { SummaryLine } from "@/hooks/useAiOrderSummary";
import type { UseReceiptScanningResult } from "@/hooks/useReceiptScanning";
import { formatCents, priceInput } from "@biterunr/shared/money";
import { BR, BR_FONT_STYLE } from "@/lib/br-theme";
import { groupOrderItemsByParticipant } from "@biterunr/shared/order-item-grouping";

function PriceField({
  label,
  cents,
  onChange,
  placeholder,
  disabled,
}: {
  label: string;
  cents: number | null;
  onChange: (price: number | null) => void;
  placeholder?: string;
  disabled: boolean;
}) {
  const [text, setText] = useState(
    cents === null ? "" : formatCents(cents).slice(1),
  );
  return (
    <View
      className="min-h-12 w-[112px] flex-row items-center gap-1 rounded-xl border px-3"
      style={{ backgroundColor: BR.paper, borderColor: BR.line2 }}
    >
      <BrText color={BR.ink3}>$</BrText>
      <TextInput
        accessibilityLabel={label}
        selectTextOnFocus
        editable={!disabled}
        keyboardType="decimal-pad"
        className="h-12 flex-1 p-0 text-right text-[17px]"
        style={[
          BR_FONT_STYLE.displaySemibold,
          { color: BR.ink, fontVariant: ["tabular-nums"] },
        ]}
        selectionColor={BR.orange}
        placeholderTextColor={BR.ink3}
        placeholder={placeholder ?? "0.00"}
        value={text}
        onChangeText={(next) => {
          const price = priceInput(next);
          if (!price) return;
          setText(price.value);
          onChange(price.cents);
        }}
      />
    </View>
  );
}

export function ReceiptConfirmationSheet({
  review,
  lines,
  location,
  nextStop,
}: {
  review: UseReceiptScanningResult;
  lines: SummaryLine[];
  location: string;
  nextStop: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const { matchedItems, prices, receiptTotal, updateMatch, manual } = review;
  const saving = review.state === "saving";
  const groups = groupOrderItemsByParticipant(lines);
  const links = new Map<string, number>();
  const unmatched: number[] = [];
  matchedItems.forEach((match, index) => {
    if (match.matchedOrderItemId && prices.has(match.matchedOrderItemId)) {
      links.set(match.matchedOrderItemId, index);
    } else unmatched.push(index);
  });
  const missing = lines.filter((line) => prices.get(line.id) == null).length;
  const subtotal = lines.reduce(
    (sum, line) => sum + BigInt(prices.get(line.id) ?? 0),
    0n,
  );
  const total = receiptTotal === null ? subtotal : BigInt(receiptTotal);
  const adjustment = total - subtotal;
  const invalid =
    total < 0n ||
    (subtotal === 0n && total !== 0n) ||
    [...prices.values()].some((value) => value !== null && value < 0);
  const save = () => {
    if (saving || invalid || missing) return;
    const confirm = () => void review.confirmMatches();
    if (!unmatched.length && adjustment >= 0n) return confirm();
    const warning = unmatched.length
      ? "Receipt lines that aren’t matched won’t be assigned to anyone. "
      : "";
    Alert.alert(
      "Check the split",
      warning +
        (adjustment
          ? "The difference between the items and the bill will be shared in proportion to each person’s order."
          : "Only the prices shown here will be saved."),
      [
        { text: "Review", style: "cancel" },
        { text: "Save prices", onPress: confirm },
      ],
    );
  };

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={review.dismissScan}
    >
      <DeliSheet>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
          style={{ backgroundColor: BR.paper }}
        >
          <View className="flex-row items-center gap-3 px-6 pb-2 pt-3">
            <View className="flex-1">
              <BrText variant="h2">
                {manual ? "Enter prices" : "Review prices"}
              </BrText>
              <BrText variant="meta" numberOfLines={1}>
                {location}
              </BrText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close price entry"
              className="h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: BR.paper2 }}
              disabled={saving}
              onPress={review.dismissScan}
            >
              <Icon name="X" size={20} color={BR.ink} />
            </Pressable>
          </View>

          {selected !== null && (
            <View
              className="mx-6 flex-row items-center gap-2 rounded-2xl px-3 py-2"
              style={{ backgroundColor: BR.orangeTint }}
            >
              <BrText className="flex-1" color={BR.orangeDeep}>
                Who ordered {matchedItems[selected].receiptItem.name}? Tap
                “Match” beside it.
              </BrText>
              <BrButton
                size="sm"
                variant="ghost"
                label="Cancel"
                onPress={() => setSelected(null)}
              />
            </View>
          )}

          <ScrollView
            className="flex-1"
            contentContainerClassName="px-4 pb-8 pt-4"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <DeliReceipt>
              {!manual &&
                review.receiptStoreName &&
                review.receiptStoreName !== location && (
                  <BrText className="mb-3" color={BR.ink2}>
                    Scanned from {review.receiptStoreName}
                  </BrText>
                )}
              {unmatched.length > 0 && selected === null && (
                <View className="mb-4">
                  <BrText variant="h3">Not matched yet</BrText>
                  <BrText variant="meta" className="mt-1">
                    These are on the receipt, but we couldn’t tell who ordered
                    them. Tap one to match it.
                  </BrText>
                  {unmatched.map((index) => {
                    const { receiptItem, id, manualPriceInCents } =
                      matchedItems[index];
                    const amount =
                      manualPriceInCents === undefined
                        ? receiptItem.priceInCents
                        : manualPriceInCents;
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        onPress={() => setSelected(index)}
                        disabled={saving}
                        className="mt-2 min-h-12 flex-row items-center gap-3 rounded-xl px-3 py-2 active:opacity-60"
                        style={{ backgroundColor: BR.paper2 }}
                      >
                        <BrText className="flex-1">
                          {receiptItem.quantity > 1
                            ? `${receiptItem.quantity} × `
                            : ""}
                          {receiptItem.name}
                        </BrText>
                        <BrText weight="bold">
                          {amount === null ? "—" : formatCents(amount)}
                        </BrText>
                        <Icon name="ChevronRight" size={18} color={BR.ink} />
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {groups.map((group) => (
                <View key={group.key} className="mb-4">
                  <BrText
                    variant="eyebrow"
                    color={BR.ink}
                    className="mb-1"
                    style={{ fontSize: 13, lineHeight: 19 }}
                  >
                    {group.displayName}
                  </BrText>
                  {group.items.map((line) => {
                    const index = links.get(line.id);
                    const match =
                      index === undefined ? null : matchedItems[index];
                    const canLink = selected !== null && match === null;
                    const price = prices.get(line.id) ?? null;
                    return (
                      <View
                        key={line.id}
                        className="flex-row items-center gap-3 py-2"
                      >
                        <View className="flex-1">
                          <BrText weight="semibold">{line.text}</BrText>
                          {match && index !== undefined && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Unlink ${match.receiptItem.name}`}
                              onPress={() => updateMatch(index, null)}
                              hitSlop={5}
                              disabled={saving}
                              className="mt-1 flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1 active:opacity-60"
                              style={{
                                backgroundColor:
                                  match.confidence < 0.7
                                    ? BR.orangeSoft
                                    : BR.paper2,
                              }}
                            >
                              <BrText
                                variant="meta"
                                color={
                                  match.confidence < 0.7
                                    ? BR.orangeDeep
                                    : BR.ink3
                                }
                                className="flex-shrink"
                              >
                                {match.confidence < 0.7
                                  ? "Is this right? "
                                  : ""}
                                {match.receiptItem.name}
                                {match.receiptItem.comboName
                                  ? ` · ${match.receiptItem.comboName}`
                                  : ""}
                              </BrText>
                              <Icon name="X" color={BR.ink2} size={14} />
                            </Pressable>
                          )}
                          {price !== null && price < 0 && (
                            <BrText variant="meta" color={BR.coralInk}>
                              Use $0 or more.
                            </BrText>
                          )}
                        </View>
                        {canLink ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Link to ${line.text}`}
                            disabled={saving}
                            onPress={() => {
                              updateMatch(selected, line.id);
                              setSelected(null);
                            }}
                            className="min-h-12 w-[112px] items-center justify-center rounded-2xl"
                            style={{ backgroundColor: BR.orangeTint }}
                          >
                            <BrText color={BR.orangeDeep} weight="bold">
                              Match
                            </BrText>
                          </Pressable>
                        ) : (
                          <PriceField
                            key={match?.id ?? line.id}
                            label={`Price for ${line.text}`}
                            cents={price}
                            onChange={(value) =>
                              review.updatePrice(line.id, value)
                            }
                            disabled={saving}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
              <DeliRule />
              <View className="flex-row items-center gap-3 pt-5">
                <View className="flex-1">
                  <BrText variant="h3">Bill total</BrText>
                  <BrText variant="meta">Include tax and tip, if any.</BrText>
                </View>
                <PriceField
                  label="Bill total including tax and tip"
                  cents={receiptTotal}
                  placeholder={formatCents(subtotal).slice(1)}
                  onChange={review.updateTotal}
                  disabled={saving}
                />
              </View>
              {adjustment !== 0n && !missing && !invalid && (
                <BrText className="mt-3" variant="meta">
                  {formatCents(adjustment)}{" "}
                  {adjustment > 0n ? "extra" : "discount"} shared in proportion
                  to item prices.
                </BrText>
              )}
            </DeliReceipt>
          </ScrollView>
          <View className="gap-2 px-6 pt-2" style={{ paddingBottom: 14 }}>
            {missing ? (
              <BrText className="text-center" variant="meta">
                {missing} {missing === 1 ? "price" : "prices"} left · Enter $0
                for free items
              </BrText>
            ) : invalid ? (
              <BrText className="text-center" color={BR.coralInk}>
                Check the item prices and bill total.
              </BrText>
            ) : null}
            <BrButton
              label={
                missing || invalid
                  ? "Save prices"
                  : (nextStop ? "Save & next stop · " : "Save & see split · ") +
                    formatCents(total)
              }
              onPress={save}
              disabled={!!missing || invalid || selected !== null}
              loading={saving}
              size="lg"
            />
          </View>
        </KeyboardAvoidingView>
      </DeliSheet>
    </Modal>
  );
}
