import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { BR } from "@/lib/br-theme";

export default function TabLayout() {
  return (
    <NativeTabs
      tintColor={BR.orange}
      iconColor={{ selected: BR.orange }}
      labelStyle={{ selected: { color: BR.orange } }}
    >
      <NativeTabs.Trigger name="index">
        <Label>Home</Label>
        <Icon sf={{ default: "house", selected: "house.fill" }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="groups">
        <Label>History</Label>
        <Icon sf="clock.arrow.circlepath" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <Label>Profile</Label>
        <Icon sf={{ default: "person", selected: "person.fill" }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
