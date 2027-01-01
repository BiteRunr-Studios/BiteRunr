import { Redirect, useLocalSearchParams } from "expo-router";

// Older links land directly in the integrated order editor.
export default function OrderItems() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  return (
    <Redirect href={orderId ? `/order/${orderId}` : "/(protected)/(tabs)"} />
  );
}
