import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useDeliLayout } from "@/lib/hooks/use-deli-layout";
import { SafeAreaView } from "react-native-safe-area-context";
import { openURL } from "expo-linking";
import { router } from "expo-router";
import {
  BrButton,
  BrIconButton,
  BrText,
  DeliCheck,
  DeliWordmark,
  SandwichRunr,
} from "@/components/br";
import { OAuthButton } from "@/components/auth/oauth-button";
import Icon from "@/components/common/icon";
import { BR } from "@/lib/br-theme";
import { useAuth } from "@/lib/convex-auth-context";

export default function SignInScreen() {
  const { pendingInvite, setPendingInvite } = useAuth();
  const [showSignIn, setShowSignIn] = useState(false);
  const { width, height, wide, left, right, gap } = useDeliLayout();
  const signingIn = showSignIn || !!pendingInvite;
  const compact = !wide && (height < 665 || width < 360);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BR.paper }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          flexDirection: wide ? "row" : "column",
          alignItems: "center",
          gap: wide ? gap : 0,
          paddingHorizontal: wide ? 0 : 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={
            wide
              ? {
                  width: left,
                  paddingHorizontal: 24,
                  alignItems: "center",
                  gap: 36,
                }
              : { width: "100%", maxWidth: 440, paddingTop: 8 }
          }
        >
          <View style={{ width: "100%", maxWidth: 440 }}>
            <View className="min-h-11 flex-row items-center justify-center">
              {signingIn && (
                <View className="absolute left-0">
                  <BrIconButton
                    name="ChevronLeft"
                    accessibilityLabel="Back to welcome"
                    onPress={() => {
                      setShowSignIn(false);
                      setPendingInvite(null);
                    }}
                  />
                </View>
              )}
              {signingIn ? (
                <DeliWordmark size={32} />
              ) : (
                <>
                  <View className="flex-1">
                    <DeliCheck size={8} />
                  </View>
                  <View className="px-3">
                    <DeliWordmark size={compact ? 35 : 41} />
                  </View>
                  <View className="flex-1">
                    <DeliCheck size={8} />
                  </View>
                </>
              )}
            </View>
          </View>
          {wide && <SandwichRunr width={Math.min(left - 48, 390)} />}
        </View>
        <View
          style={
            wide
              ? { width: right, paddingHorizontal: 20, alignItems: "center" }
              : { width: "100%", maxWidth: 440, flexGrow: 1, paddingBottom: 20 }
          }
        >
          <View
            style={{ width: "100%", maxWidth: 400, flexGrow: wide ? 0 : 1 }}
          >
            {signingIn ? (
              <>
                <View className="grow items-center justify-center py-5">
                  {!wide && <SandwichRunr width={compact ? 135 : 206} />}
                  <BrText variant="h1" className="mt-5 text-center">
                    {pendingInvite ? "Join your group" : "Sign in"}
                  </BrText>
                  <BrText
                    color={BR.ink2}
                    className="mt-2 max-w-[300px] text-center"
                  >
                    {pendingInvite
                      ? "Sign in to return to your invite."
                      : "Order together and keep track of who’s paid."}
                  </BrText>
                </View>
                <View className="gap-3">
                  <BrButton
                    label="Continue with email"
                    leftSlot={<Icon name="Mail" color={BR.ink} size={21} />}
                    onPress={() => router.push("/(auth)/email-sign-in")}
                    size="lg"
                  />
                  <OAuthButton provider="apple" />
                  <OAuthButton provider="google" />
                </View>
                <Pressable
                  onPress={() => router.push("/(auth)/sign-up")}
                  accessibilityRole="button"
                  className="items-center justify-center py-5 active:opacity-70"
                >
                  <BrText weight="bold">Create an account</BrText>
                </Pressable>
                <BrText variant="meta" className="text-center">
                  By continuing you agree to BiteRunr’s{" "}
                  <BrText
                    variant="meta"
                    color={BR.ink2}
                    accessibilityRole="link"
                    onPress={() => openURL("https://app.biterunr.com/privacy")}
                    className="underline"
                  >
                    Terms and Privacy
                  </BrText>
                </BrText>
              </>
            ) : (
              <>
                <View className="grow items-center justify-center py-7">
                  {!wide && (
                    <SandwichRunr
                      width={Math.min(width - 48, compact ? 235 : 355)}
                    />
                  )}
                  <BrText
                    variant="h1"
                    className="mt-4 text-center"
                    style={{
                      fontSize: compact ? 40 : 51,
                      lineHeight: compact ? 44 : 54,
                      letterSpacing: -2.45,
                    }}
                  >
                    Good eats.{"\n"}Even splits.
                  </BrText>
                  <BrText
                    color={BR.ink2}
                    className="mt-4 max-w-[275px] text-center"
                  >
                    Split the bill in seconds, even{"\n"}without an account.
                  </BrText>
                </View>
                <View className="gap-3">
                  <BrButton
                    label="Split a bill"
                    size="lg"
                    rightSlot={
                      <Icon name="ArrowRight" color={BR.ink} size={20} />
                    }
                    onPress={() => router.push("/split")}
                  />
                  <Pressable
                    accessibilityRole="button"
                    className="min-h-12 items-center justify-center active:opacity-60"
                    onPress={() => setShowSignIn(true)}
                  >
                    <BrText weight="bold">Sign in for group orders</BrText>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
