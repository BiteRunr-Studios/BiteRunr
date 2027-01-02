import type React from "react";
import {
  Pressable,
  type PressableProps,
  ActivityIndicator,
  View,
  StyleSheet,
} from "react-native";
import { BR, BR_RADIUS } from "@/lib/br-theme";
import Icon, { type IconName } from "@/components/common/icon";
import { BrText } from "./text";

type Variant =
  | "primary"
  | "ghost"
  | "ink"
  | "mint"
  | "mintSoft"
  | "soft"
  | "plain"
  | "danger";

interface BrButtonProps extends Omit<PressableProps, "children"> {
  variant?: Variant;
  label: string;
  loading?: boolean;
  pill?: boolean;
  /** Drawn in the label color. Use leftSlot for anything else. */
  icon?: IconName;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  fullWidth?: boolean;
  /** "sm" is for secondary actions inside rows and headers. */
  size?: "sm" | "md" | "lg";
}

export function BrButton({
  variant = "primary",
  label,
  loading,
  pill,
  icon,
  leftSlot,
  rightSlot,
  size = "md",
  fullWidth = size !== "sm",
  style,
  disabled,
  ...rest
}: BrButtonProps) {
  const v = VARIANTS[variant];
  const primary = variant === "primary";
  const plain = variant === "plain";
  const metrics = SIZES[size];
  const outlined = variant === "ghost" || variant === "danger";
  const border = primary ? 2 : outlined ? 1.25 : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      hitSlop={plain ? 8 : undefined}
      {...rest}
      cssInterop={false}
      disabled={disabled || loading}
      style={(state) => [
        styles.base,
        {
          backgroundColor: v.bg,
          borderColor: primary ? BR.ink : BR.line2,
          borderWidth: border,
          borderBottomWidth:
            primary && !state.pressed ? (size === "sm" ? 3 : 5) : border,
          borderRadius: pill ? 999 : BR_RADIUS.md,
          minHeight: metrics.height,
          paddingVertical: metrics.padding,
          paddingHorizontal: plain ? 0 : size === "sm" ? 14 : 18,
          opacity: disabled ? 0.5 : plain && state.pressed ? 0.6 : 1,
          alignSelf: fullWidth
            ? "stretch"
            : size === "sm"
              ? "center"
              : "flex-start",
          transform: [{ scale: state.pressed ? 0.98 : 1 }],
        },
        typeof style === "function" ? style(state) : style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={metrics.icon} color={v.fg} />}
          {leftSlot}
          <BrText
            color={v.fg}
            weight="bold"
            style={{
              fontSize: metrics.font,
              lineHeight: metrics.font + 6,
              flexShrink: 1,
              textAlign: "center",
            }}
          >
            {label}
          </BrText>
          {rightSlot}
        </View>
      )}
    </Pressable>
  );
}

const SIZES = {
  sm: { height: 44, padding: 8, font: 15, icon: 16 },
  md: { height: 52, padding: 10, font: 16, icon: 18 },
  lg: { height: 60, padding: 13, font: 18, icon: 20 },
};

const VARIANTS: Record<Variant, { bg: string; fg: string }> = {
  primary: { bg: BR.orange, fg: "#3B160E" },
  ghost: { bg: "transparent", fg: BR.ink },
  ink: { bg: BR.ink, fg: "#fff" },
  mint: { bg: BR.mint, fg: BR.ink },
  mintSoft: {
    bg: BR.mintSoft,
    fg: BR.mintInk,
  },
  soft: { bg: BR.paper2, fg: BR.ink },
  // No background or side padding, so it lines up with the text around it.
  plain: { bg: "transparent", fg: BR.ink },
  danger: { bg: "transparent", fg: BR.coralInk },
};

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    maxWidth: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
