import { View, type ViewProps } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BR } from "@/lib/br-theme";
import { BrText } from "./text";

export function DeliWordmark({ size = 34 }: { size?: number }) {
  return (
    <BrText
      accessibilityRole="header"
      allowFontScaling={false}
      style={{
        fontFamily: "Fraunces_900Black_Italic",
        fontSize: size,
        lineHeight: Math.ceil(size * 1.36),
        letterSpacing: -size * 0.075,
        paddingHorizontal: 5,
        textShadowOffset: { width: 1, height: 2 },
        textShadowRadius: 0,
        textShadowColor: BR.orange,
        transform: [{ rotate: "-4deg" }],
      }}
    >
      BiteRunr
    </BrText>
  );
}

// One path per strip, including on wide screens.
const checks = `M0 0${"h1v1h-1v-1m1 1h1v1h-1v-1m1 -1".repeat(160)}`;
const teeth = `M0 0${"l9 8 9 -8".repeat(96)}Z`;

export function DeliCheck({ size = 7 }: { size?: number }) {
  return (
    <Svg width="100%" height={size * 2} pointerEvents="none" accessible={false}>
      <Path d={checks} scale={size} fill={BR.orange} />
    </Svg>
  );
}

export function DeliRule() {
  return (
    <Svg width="100%" height={2} pointerEvents="none" accessible={false}>
      <Path
        d="M0 1H2048"
        stroke={BR.ink}
        strokeOpacity={0.35}
        strokeDasharray="6 5"
        strokeWidth={1.6}
      />
    </Svg>
  );
}

export function DeliReceipt({
  children,
  style,
  compact,
  ...props
}: ViewProps & { compact?: boolean }) {
  return (
    <View
      {...props}
      style={[
        {
          shadowColor: BR.ink,
          shadowOpacity: 0.1,
          shadowOffset: { width: 0, height: 3 },
          shadowRadius: 3,
        },
        style,
      ]}
    >
      <Svg width="100%" height={8} pointerEvents="none" accessible={false}>
        <Path d={teeth} fill={BR.card} transform="translate(0 8) scale(1 -1)" />
      </Svg>
      <View style={{ backgroundColor: BR.card, paddingTop: 6 }}>
        <DeliCheck />
        <View
          style={{ paddingHorizontal: 18, paddingVertical: compact ? 8 : 18 }}
        >
          {children}
        </View>
      </View>
      {/* Overlap by a point so no seam shows on a dark backdrop. */}
      <Svg
        width="100%"
        height={8}
        pointerEvents="none"
        accessible={false}
        style={{ marginTop: -1 }}
      >
        <Path d={teeth} fill={BR.card} />
      </Svg>
    </View>
  );
}
