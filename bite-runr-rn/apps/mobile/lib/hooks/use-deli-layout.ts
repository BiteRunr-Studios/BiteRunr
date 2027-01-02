import { useWindowDimensions } from "react-native";
import {
  useSafeAreaFrame,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { deliLayout } from "@/lib/deli-layout";

export function useDeliLayout() {
  const { fontScale } = useWindowDimensions();
  return deliLayout(useSafeAreaFrame(), useSafeAreaInsets(), fontScale);
}
