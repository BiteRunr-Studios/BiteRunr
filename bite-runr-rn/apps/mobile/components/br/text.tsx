import type React from "react";
import { Text, type TextProps, type TextStyle, StyleSheet } from "react-native";
import { cssInterop } from "nativewind";
import { BR, BR_FONT } from "@/lib/br-theme";

type Variant =
  | "h1"
  | "h2"
  | "h3"
  | "body"
  | "label"
  | "meta"
  | "eyebrow"
  | "mono";

interface BrTextProps extends TextProps {
  variant?: Variant;
  italic?: boolean;
  color?: string;
  weight?: "regular" | "medium" | "semibold" | "bold" | "extrabold";
  children?: React.ReactNode;
}

function BrTextInner({
  variant = "body",
  italic,
  color,
  weight,
  style,
  children,
  ...rest
}: BrTextProps) {
  const base = styles[variant];
  const fontStyle: TextStyle = italic ? { fontStyle: "italic" } : {};
  const colorStyle: TextStyle = color ? { color } : {};
  const mono = variant === "mono" || variant === "eyebrow";
  const weightStyle = weight && {
    fontFamily: (mono ? MONO_WEIGHTS : DISPLAY_WEIGHTS)[weight],
  };
  return (
    <Text {...rest} style={[base, fontStyle, colorStyle, weightStyle, style]}>
      {children}
    </Text>
  );
}

export const BrText = cssInterop(BrTextInner, { className: "style" });

const DISPLAY_WEIGHTS = {
  regular: BR_FONT.displayRegular,
  medium: BR_FONT.displayMedium,
  semibold: BR_FONT.displaySemibold,
  bold: BR_FONT.display,
  extrabold: BR_FONT.displayExtraBold,
};

const MONO_WEIGHTS = {
  regular: BR_FONT.mono,
  medium: BR_FONT.mono,
  semibold: BR_FONT.monoSemibold,
  bold: BR_FONT.monoBold,
  extrabold: BR_FONT.monoBold,
};

const styles = StyleSheet.create({
  h1: {
    fontFamily: BR_FONT.serif,
    fontSize: 36,
    lineHeight: 43,
    letterSpacing: -1.35,
    color: BR.ink,
  },
  h2: {
    fontFamily: BR_FONT.serif,
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.85,
    color: BR.ink,
  },
  h3: {
    fontFamily: BR_FONT.display,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.4,
    color: BR.ink,
  },
  body: {
    fontFamily: BR_FONT.displayMedium,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.1,
    color: BR.ink,
  },
  label: {
    fontSize: 13,
    fontFamily: BR_FONT.displaySemibold,
    color: BR.ink2,
  },
  meta: {
    fontFamily: BR_FONT.displayMedium,
    fontSize: 14,
    lineHeight: 19,
    color: BR.ink3,
  },
  eyebrow: {
    fontFamily: BR_FONT.monoSemibold,
    fontSize: 12,
    letterSpacing: 1.3,
    textTransform: "uppercase",
    color: BR.ink2,
  },
  mono: {
    fontFamily: BR_FONT.mono,
    fontSize: 13,
    color: BR.ink2,
  },
});
