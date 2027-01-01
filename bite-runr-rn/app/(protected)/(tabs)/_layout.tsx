import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "@/components/common/icon";
import { BR, BR_FONT } from "@/lib/br-theme";

const tabs = [
  ["index", "Home", "House"],
  ["groups", "History", "History"],
  ["account", "Profile", "UserRound"],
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
      {tabs.map(([name, title, glyph]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused, color }) => (
              <Icon
                name={glyph}
                size={24}
                color={color}
                fill={focused ? BR.orange : "none"}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
