import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { SlideInDown } from "react-native-reanimated";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Icon, { type IconName } from "@/components/common/icon";
import { BR } from "@/lib/br-theme";
import { DeliReceipt, DeliRule } from "./deli";
import { BrIconButton } from "./icon-button";
import { BrText } from "./text";

/** One person's receipt, slid up over the screen with what you can do. */
export function TicketSheet({
  avatar,
  title,
  subtitle,
  children,
  onClose,
}: {
  avatar: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(59, 22, 14, 0.5)" },
          ]}
        />
        <Ticket>
          <View className="flex-row items-center gap-3 pb-4">
            {avatar}
            <View className="flex-1">
              <BrText variant="h2" numberOfLines={2}>
                {title}
              </BrText>
              {!!subtitle && <BrText variant="meta">{subtitle}</BrText>}
            </View>
            <BrIconButton
              name="X"
              accessibilityLabel="Close"
              onPress={onClose}
            />
          </View>
          {children}
        </Ticket>
      </SafeAreaProvider>
    </Modal>
  );
}

function Ticket({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={{
        flex: 1,
        justifyContent: "flex-end",
        alignItems: "center",
        paddingTop: insets.top + 24,
        paddingBottom: Math.max(insets.bottom, 16),
        paddingLeft: insets.left + 16,
        paddingRight: insets.right + 16,
      }}
    >
      <Animated.View
        entering={SlideInDown.duration(280)}
        style={{ width: "100%", maxWidth: 440, flexShrink: 1 }}
      >
        <ScrollView bounces={false} style={{ flexGrow: 0 }}>
          <DeliReceipt>{children}</DeliReceipt>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** A tappable receipt line. */
export function TicketAction({
  icon,
  title,
  detail,
  destructive,
  loading,
  disabled,
  onPress,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  destructive?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const color = destructive ? BR.coralInk : BR.ink;
  return (
    <>
      <DeliRule />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={detail}
        accessibilityState={{ disabled, busy: loading }}
        disabled={disabled || loading}
        onPress={onPress}
        className="min-h-16 flex-row items-center gap-3 py-4 active:opacity-60"
      >
        <View
          className="h-11 w-11 items-center justify-center rounded-full border-2"
          style={{
            backgroundColor: destructive ? BR.card : BR.orange,
            borderColor: color,
          }}
        >
          {loading ? (
            <ActivityIndicator color={color} />
          ) : (
            <Icon name={icon} size={20} color={color} />
          )}
        </View>
        <View className="flex-1 gap-0.5">
          <BrText weight="bold" color={color} style={{ fontSize: 17 }}>
            {title}
          </BrText>
          {!!detail && (
            <BrText variant="meta" color={BR.ink2}>
              {detail}
            </BrText>
          )}
        </View>
        <Icon name="ChevronRight" size={18} color={BR.ink3} />
      </Pressable>
    </>
  );
}
