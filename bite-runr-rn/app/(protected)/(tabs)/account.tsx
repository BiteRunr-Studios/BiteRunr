import { DeliPage } from "@/components/br/page";
import { useContext } from "react";
import { OrderAlertsContext } from "@/lib/hooks/use-push-notifications";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { router } from "expo-router";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { BrAvatar, BrText, DeliCheck } from "@/components/br";
import Icon from "@/components/common/icon";
import { BR } from "@/lib/br-theme";
import { useAuth } from "@/lib/convex-auth-context";

export default function ProfileTab() {
  const { signOut } = useAuth();
  const enableAlerts = useContext(OrderAlertsContext);
  const user = useQuery(api.users.getCurrentUser);
  const count = useQuery(api.friends.pendingRequestCount) ?? 0;
  const name =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "My profile";
  const links = [
    {
      title: "Friends and squads",
      icon: "Users",
      href: count ? "/account/friends?tab=requests" : "/account/friends",
      count,
    },
    {
      title: "Payments and payouts",
      icon: "Wallet",
      href: "/account/payments",
      count: 0,
    },
    {
      title: "Help",
      icon: "CircleQuestionMark",
      href: "/account/support",
      count: 0,
    },
  ] as const;
  function confirmSignOut() {
    Alert.alert("Sign out of BiteRunr?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut();
          } catch {
            Alert.alert(
              "Couldn’t sign out",
              "Check your connection and try again.",
            );
          }
        },
      },
    ]);
  }
  return (
    <DeliPage vertical="top">
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-6 pt-4"
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <BrText variant="h1" className="mb-4">
          Profile
        </BrText>
        <DeliCheck />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/account/account-info")}
          className="flex-row items-center gap-4 border-b py-6 active:opacity-60"
          style={{ borderBottomColor: BR.line2 }}
        >
          {user === undefined ? (
            <ActivityIndicator color={BR.orange} />
          ) : (
            <BrAvatar
              name={name}
              avatarUrl={user?.avatarUrl}
              size={62}
              ring={BR.ink}
            />
          )}
          <View className="flex-1 gap-1">
            <BrText variant="h2" numberOfLines={2}>
              {name}
            </BrText>
            <BrText color={BR.orangeDeep} weight="bold">
              Edit profile
            </BrText>
          </View>
          <Icon name="Pencil" size={18} color={BR.ink} />
        </Pressable>
        {enableAlerts && (
          <Pressable
            accessibilityRole="button"
            className="flex-row items-center gap-4 border-b py-5 active:opacity-60"
            style={{ borderBottomColor: BR.line2 }}
            onPress={enableAlerts}
          >
            <Icon name="Bell" color={BR.ink} size={22} />
            <BrText
              className="flex-1"
              weight="semibold"
              style={{ fontSize: 18 }}
            >
              Turn on order alerts
            </BrText>
          </Pressable>
        )}
        {links.map((link) => (
          <Pressable
            key={link.title}
            accessibilityRole="button"
            className="flex-row items-center gap-4 border-b py-5 active:opacity-60"
            style={{ borderBottomColor: BR.line2 }}
            onPress={() => router.push(link.href)}
          >
            <Icon name={link.icon} color={BR.ink} size={22} />
            <BrText
              className="flex-1"
              weight="semibold"
              style={{ fontSize: 18 }}
            >
              {link.title}
            </BrText>
            {link.count > 0 && (
              <BrText weight="bold" color={BR.orangeDeep}>
                {link.count} new
              </BrText>
            )}
            <Icon name="ChevronRight" color={BR.ink3} size={18} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          className="mt-7 min-h-12 flex-row items-center gap-4 self-start active:opacity-60"
        >
          <Icon name="LogOut" color={BR.ink3} size={20} />
          <BrText color={BR.ink2}>Sign out</BrText>
        </Pressable>
      </ScrollView>
    </DeliPage>
  );
}
