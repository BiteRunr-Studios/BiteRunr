import { useNavigation, useRoute } from "@react-navigation/native";
import { router } from "expo-router";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrIconButton } from "./icon-button";

function useBack(): "native" | "native-side" | "page" {
  const navigation = useNavigation();
  const route = useRoute();
  const { left, right } = useSafeAreaInsets();
  // The first screen in a stack has no native back button, for example after
  // opening a link.
  const first = navigation.getState()?.routes[0]?.key === route.key;
  if (Platform.OS !== "ios" || first) return "page";
  // A vertical bar arrives as a side inset.
  return left > 0 || right > 0 ? "native-side" : "native";
}

/** Whether the back button takes up the start of the page's first row. */
export function useBackInRow() {
  return useBack() !== "native-side";
}

/**
 * Put this where the back button goes. It leaves room for the native one and
 * only draws its own when the system has none to show. Pair it with NATIVE_BACK.
 */
export function DeliBack({
  onPress = () =>
    router.canGoBack() ? router.back() : router.replace("/(protected)/(tabs)"),
}: {
  onPress?: () => void;
}) {
  const back = useBack();
  if (back === "native-side") return null;
  if (back === "native") return <View className="h-11 w-11" />;
  return (
    <BrIconButton
      name="ChevronLeft"
      accessibilityLabel="Back"
      onPress={onPress}
    />
  );
}
