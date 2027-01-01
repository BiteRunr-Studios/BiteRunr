import type React from "react";
import {
  Pressable,
  type PressableProps,
  ActivityIndicator,
  View,
  StyleSheet,
} from "react-native";
import { BR, BR_RADIUS } from "@/lib/br-theme";
import { BrText } from "./text";

type Variant = "primary" | "ghost" | "ink" | "mint" | "mintSoft";

interface BrButtonProps extends Omit<PressableProps, "children"> {
  variant?: Variant;
  label: string;
  loading?: boolean;
  pill?: boolean;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  fullWidth?: boolean;
  size?: "md" | "lg";
}

export function BrButton({
  variant = "primary",
  label,
  loading,
  pill,
  leftSlot,
  rightSlot,
  fullWidth = true,
  size = "md",
  style,
  disabled,
  ...rest
}: BrButtonProps) {
  const v = VARIANTS[variant];
  const primary = variant === "primary";
  const border = primary ? 2 : variant === "ghost" ? 1.25 : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      {...rest}
      cssInterop={false}
      disabled={disabled || loading}
      style={(state) => [
        styles.base,
        {
          backgroundColor: v.bg,
          borderColor: primary ? BR.ink : BR.line2,
          borderWidth: border,
          borderBottomWidth: primary && !state.pressed ? 5 : border,
          borderRadius: pill ? 999 : BR_RADIUS.md,
          minHeight: size === "lg" ? 60 : 52,
          paddingVertical: size === "lg" ? 13 : 10,
          paddingHorizontal: 18,
          opacity: disabled ? 0.5 : 1,
          alignSelf: fullWidth ? "stretch" : "flex-start",
          transform: [{ scale: state.pressed ? 0.98 : 1 }],
        },
        typeof style === "function" ? style(state) : style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.row}>
          {leftSlot}
          <BrText
            color={v.fg}
            weight="bold"
            style={{
              fontSize: size === "lg" ? 18 : 16,
              lineHeight: size === "lg" ? 24 : 22,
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

const VARIANTS: Record<Variant, { bg: string; fg: string }> = {
  primary: { bg: BR.orange, fg: "#3B160E" },
  ghost: { bg: "transparent", fg: BR.ink },
  ink: { bg: BR.ink, fg: "#fff" },
  mint: { bg: BR.mint, fg: BR.ink },
  mintSoft: {
    bg: BR.mintSoft,
    fg: BR.mintInk,
  },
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
