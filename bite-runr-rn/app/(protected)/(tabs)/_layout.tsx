import { Image } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BR, BR_FONT } from "@/lib/br-theme";
import { TAB_ICONS } from "@/lib/tab-icons";

const tabs = [
  ["index", "Home", "home"],
  ["groups", "History", "history"],
  ["account", "Profile", "profile"],
] as const;

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: BR.ink,
        tabBarInactiveTintColor: BR.ink2,
        tabBarStyle: {
          backgroundColor: BR.paper,
          borderTopColor: BR.line,
          elevation: 0,
          height: 64 + bottom,
          paddingTop: 6,
          paddingBottom: bottom + 5,
        },
        tabBarLabelStyle: { fontFamily: BR_FONT.displaySemibold, fontSize: 13 },
      }}
    >
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused }) => (
              <Image
                source={TAB_ICONS[icon][focused ? "selected" : "default"]}
                style={{ width: 30, height: 30 }}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
