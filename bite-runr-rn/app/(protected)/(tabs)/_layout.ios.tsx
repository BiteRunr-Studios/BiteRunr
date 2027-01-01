import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { BR } from "@/lib/br-theme";
import { TAB_ICONS } from "@/lib/tab-icons";

export default function TabLayout() {
  return (
    <NativeTabs
      tintColor={BR.orange}
      labelStyle={{ selected: { color: BR.orange } }}
    >
      <NativeTabs.Trigger name="index">
        <Label>Home</Label>
        <Icon src={TAB_ICONS.home} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="groups">
        <Label>History</Label>
        <Icon src={TAB_ICONS.history} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <Label>Profile</Label>
        <Icon src={TAB_ICONS.profile} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
