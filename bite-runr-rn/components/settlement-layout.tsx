import { DeliPage } from "@/components/br/page";
import { useDeliLayout } from "@/lib/hooks/use-deli-layout";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { BrText, DeliReceipt, DeliRule } from "@/components/br";
import Icon from "@/components/common/icon";
import { BR } from "@/lib/br-theme";
import { formatCents } from "@/lib/money";

export function BillScreen({
  title,
  children,
  action,
  loading,
  unavailable,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  loading?: boolean;
  unavailable?: boolean;
}) {
  return (
    <DeliPage>
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace("/(protected)/(tabs)")
          }
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: BR.paper2 }}
        >
          <Icon name="ChevronLeft" size={23} color={BR.ink} />
        </Pressable>
        <BrText
          accessibilityRole="header"
          variant="h2"
          numberOfLines={2}
          className="flex-1 text-center"
        >
          {title}
        </BrText>
        {action ?? <View className="w-11" />}
      </View>
      {unavailable || loading ? (
        <View className="flex-1 items-center justify-center px-6">
          {unavailable ? (
            <BrText>This bill is no longer available.</BrText>
          ) : (
            <ActivityIndicator size="large" color={BR.orange} />
          )}
        </View>
      ) : (
        children
      )}
    </DeliPage>
  );
}

export function BillReceipt({ children }: { children: ReactNode }) {
  return (
    <ScrollView className="flex-1" contentContainerClassName="px-4 pt-4 pb-8">
      <DeliReceipt>{children}</DeliReceipt>
    </ScrollView>
  );
}

export function SplitHeader({ children }: { children: ReactNode }) {
  return (
    <>
      <DeliRule />
      <View className="flex-row flex-wrap items-center justify-between gap-2 pt-3">
        <BrText
          variant="eyebrow"
          color={BR.ink}
          style={{ fontSize: 13 }}
          accessibilityRole="header"
        >
          The split
        </BrText>
        {children}
      </View>
    </>
  );
}

export function Balance({
  amount,
  label,
  children,
}: {
  amount: number | bigint;
  label: string;
  children?: ReactNode;
}) {
  const layout = useDeliLayout();
  const width = Math.min(layout.width, 620);
  const fontScale = layout.fontScale;
  const value = formatCents(amount);
  // Leave room for the receipt margins and keep all cents visible on small phones.
  const fontSize = Math.min(
    56,
    Math.floor((width - 72) / (0.7 * value.length * fontScale)),
  );
  return (
    <View className="items-center gap-1 pb-5 pt-2">
      <BrText
        variant="eyebrow"
        color={BR.ink}
        className="text-center"
        style={{ fontSize: 13, lineHeight: 19 }}
      >
        {label}
      </BrText>
      <BrText
        variant="h1"
        numberOfLines={1}
        style={{
          width: "100%",
          fontSize,
          lineHeight: Math.ceil(fontSize * 1.22),
          letterSpacing: -fontSize * 0.025,
          textAlign: "center",
        }}
      >
        {value}
      </BrText>
      {children}
    </View>
  );
}

export function AmountRow({
  label,
  amount,
  strong,
}: {
  label: string;
  amount: number | bigint | null;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-baseline justify-between gap-4 py-1.5">
      <BrText
        className="flex-1"
        weight={strong ? "bold" : "medium"}
        color={strong ? BR.ink : BR.ink2}
      >
        {label}
      </BrText>
      {amount !== null && (
        <BrText
          weight={strong ? "bold" : "semibold"}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {formatCents(amount)}
        </BrText>
      )}
    </View>
  );
}

export function isPaid(status: string) {
  return status === "confirmed" || status === "settled_in_person";
}
