import type { ReactNode } from "react";
import { View } from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
  type Edge,
} from "react-native-safe-area-context";
import { BR } from "@/lib/br-theme";

// A native sheet can have a different frame and insets from its window.
export function DeliSheet({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider style={{ backgroundColor: BR.paper }}>
      <DeliPage>{children}</DeliPage>
    </SafeAreaProvider>
  );
}

const edges: Record<"all" | "top" | "bottom", Edge[]> = {
  all: ["left", "right", "top", "bottom"],
  top: ["left", "right", "top"],
  bottom: ["left", "right", "bottom"],
};

export function DeliPage({
  children,
  vertical = "all",
  maxWidth = 620,
  header = false,
}: {
  children: ReactNode;
  vertical?: keyof typeof edges;
  maxWidth?: number;
  header?: boolean;
}) {
  const { left, right } = useSafeAreaInsets();
  const flex = header ? undefined : 1;
  return (
    <View style={{ flex, backgroundColor: BR.paper }}>
      <SafeAreaView
        edges={edges[vertical]}
        style={{
          flex,
          alignSelf: "center",
          width: "100%",
          maxWidth: maxWidth + left + right,
        }}
      >
        {children}
      </SafeAreaView>
    </View>
  );
}
