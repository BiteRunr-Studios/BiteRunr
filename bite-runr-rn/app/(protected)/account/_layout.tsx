import { DeliPage } from "@/components/br/page";
import { Stack } from "expo-router";
import { View } from "react-native";
import { BrIconButton, BrText, DeliCheck } from "@/components/br";
import { BR } from "@/lib/br-theme";

export default function AccountLayout() {
  return (
    <Stack
      screenOptions={{
        freezeOnBlur: true,
        contentStyle: { backgroundColor: BR.paper },
        header: ({ navigation, options, route }) => (
          <DeliPage vertical="top" header>
            <View className="flex-row items-center px-5 py-3">
              <BrIconButton
                name="ChevronLeft"
                accessibilityLabel="Back"
                onPress={() => navigation.goBack()}
              />
              <BrText
                variant="h2"
                className="flex-1 text-center"
                accessibilityRole="header"
              >
                {options.title}
              </BrText>
              <View className="w-11" />
            </View>
            {route.name !== "payments" && (
              <View className="px-6 pb-4">
                <DeliCheck />
              </View>
            )}
          </DeliPage>
        ),
      }}
    >
      <Stack.Screen name="account-info" options={{ title: "Edit profile" }} />
      <Stack.Screen name="friends" options={{ title: "Friends" }} />
      <Stack.Screen name="payments" options={{ title: "Payments" }} />
      <Stack.Screen name="support" options={{ title: "Help" }} />
    </Stack>
  );
}
