import type { ReactNode } from "react";
import { View } from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
  type Edge,
} from "react-native-safe-area-context";
import { BR } from "@/lib/br-theme";
import { DeliBack, useBackInRow } from "./back";
import { DeliCheck } from "./deli";
import { BrText } from "./text";

// A native sheet can have a different frame and insets from its window.
export function DeliSheet({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider style={{ backgroundColor: BR.paper }}>
      <DeliPage>{children}</DeliPage>
    </SafeAreaProvider>
  );
}

/** Title row for the screens under Profile. */
export function DeliHeader({ title }: { title: string }) {
  const backInRow = useBackInRow();
  return (
    <>
      <View className="flex-row items-center px-5 py-3">
        <DeliBack />
        <BrText
          variant="h2"
          className={backInRow ? "flex-1 text-center" : "flex-1 pl-1"}
          accessibilityRole="header"
        >
          {title}
        </BrText>
        {backInRow && <View className="w-11" />}
      </View>
      <View className="px-6 pb-4">
        <DeliCheck />
      </View>
    </>
  );
}

const edges: Record<"all" | "top", Edge[]> = {
  all: ["left", "right", "top", "bottom"],
  top: ["left", "right", "top"],
};

export function DeliPage({
  children,
  vertical = "all",
  maxWidth = 620,
}: {
  children: ReactNode;
  vertical?: keyof typeof edges;
  maxWidth?: number;
}) {
  const { left, right } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: BR.paper }}>
      <SafeAreaView
        edges={edges[vertical]}
        style={{
          flex: 1,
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
