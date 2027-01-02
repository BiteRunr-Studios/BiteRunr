import type { NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { Platform } from "react-native";
import { BR } from "@/lib/br-theme";

// Apple's own back button and nothing else in the bar. iOS moves it under the
// camera when the bars run down the side, as they do on iPhone Duo. Only true
// bar items move there, so keep other actions in the page.
export const NATIVE_BACK: NativeStackNavigationOptions =
  Platform.OS === "ios"
    ? {
        headerShown: true,
        headerTransparent: true,
        headerTitle: "",
        headerTintColor: BR.ink,
        headerBackButtonDisplayMode: "minimal",
      }
    : { headerShown: false };
