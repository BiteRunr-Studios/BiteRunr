import { DeliPage } from "@/components/br/page";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/lib/convex-auth-context";
import { inviteCodeFrom } from "@/lib/run-flow";
import Icon from "@/components/common/icon";
import { InviteScanner } from "@/components/invite-scanner";
import {
  BrAvatar,
  BrButton,
  BrIconButton,
  BrText,
  DeliCheck,
} from "@/components/br";
import { BR, BR_FONT_STYLE } from "@/lib/br-theme";

export default function JoinOrderPage() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const rawCodeParam = Array.isArray(params.code)
    ? params.code[0]
    : params.code;
  const initialCode = inviteCodeFrom(rawCodeParam ?? "");
  const { isReady, isLoggedIn, setPendingInvite } = useAuth();
  const [input, setInput] = useState(initialCode ?? "");
  const [scanning, setScanning] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = inviteCodeFrom(input);
  const validation = useQuery(
    api.orderInvites.validateInvite,
    code ? { code } : "skip",
  );
  const joinOrder = useMutation(api.orderInvites.joinOrder);

  useEffect(() => {
    if (isLoggedIn) setPendingInvite(null);
  }, [isLoggedIn, setPendingInvite]);

  function updateCode(value: string) {
    const parsed = inviteCodeFrom(value);
    if (parsed) Keyboard.dismiss();
    setInput(parsed ?? value.toUpperCase());
    setError(null);
    setScanning(false);
  }

  async function handleJoin() {
    if (!code || !validation?.valid || isJoining) return;
    if (!isLoggedIn) {
      setPendingInvite(code);
      router.replace("/(auth)/sign-in");
      return;
    }
    setIsJoining(true);
    setError(null);
    try {
      const result = await joinOrder({ code });
      router.replace(`/(protected)/order/${result.orderId}`);
    } catch {
      setError("Couldn’t join the order. Check the invite and try again.");
      setIsJoining(false);
    }
  }

  function close() {
    if (scanning) setScanning(false);
    else if (router.canGoBack()) router.back();
    else router.replace(isLoggedIn ? "/(protected)/(tabs)" : "/(auth)/sign-in");
  }

  if (
    isLoggedIn &&
    validation?.isAlreadyMember &&
    validation.order &&
    !isJoining
  ) {
    return <Redirect href={`/(protected)/order/${validation.order.id}`} />;
  }

  const creatorName =
    `${validation?.creator?.firstName ?? ""} ${validation?.creator?.lastName ?? ""}`.trim() ||
    "Your host";
  const participants = validation?.order?.participantCount ?? 0;
  const invalid = validation && !validation.valid;
  const showInput = !initialCode || code !== initialCode || invalid;

  return (
    <DeliPage>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow px-6 pb-6 pt-2"
      >
        <BrIconButton
          name={scanning ? "ChevronLeft" : "X"}
          accessibilityLabel={scanning ? "Back to invite code" : "Close invite"}
          onPress={isJoining ? undefined : close}
        />
        <View className="my-4">
          <DeliCheck size={6} />
        </View>
        <BrText variant="h1" className="mb-3">
          {scanning ? "Scan an invite" : "Join an order"}
        </BrText>
        {scanning ? (
          <InviteScanner onScan={updateCode} onEnterCode={close} />
        ) : (
          <>
            {showInput && (
              <View>
                <BrText color={BR.ink2}>
                  Enter your 8-character code or paste an invite link.
                </BrText>
                <TextInput
                  value={input}
                  onChangeText={updateCode}
                  editable={!isJoining}
                  placeholder="AB2CDEFG"
                  placeholderTextColor={BR.ink3}
                  selectionColor={BR.orange}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoFocus={!code}
                  selectTextOnFocus
                  accessibilityLabel="Invite code or link"
                  returnKeyType="done"
                  className="mt-5 h-16 rounded-xl px-4 text-center text-[24px]"
                  style={{
                    ...BR_FONT_STYLE.monoBold,
                    backgroundColor: BR.card,
                    borderWidth: 1.5,
                    borderColor: invalid ? BR.coralInk : BR.line2,
                    letterSpacing: 2,
                    color: BR.ink,
                  }}
                />
                {(invalid || (!code && input.length >= 8)) && (
                  <BrText
                    color={BR.coralInk}
                    accessibilityRole="alert"
                    className="mt-3"
                  >
                    {validation?.error ?? "Check the code or link."}
                  </BrText>
                )}
                {!validation?.valid && (
                  <BrButton
                    label="Scan QR code"
                    variant="ghost"
                    style={{ marginTop: 16 }}
                    leftSlot={<Icon name="ScanLine" size={20} color={BR.ink} />}
                    onPress={() => {
                      Keyboard.dismiss();
                      setScanning(true);
                    }}
                  />
                )}
              </View>
            )}
            {!isReady || (code && !validation) ? (
              <ActivityIndicator
                size="large"
                color={BR.orange}
                className="mt-8"
              />
            ) : validation?.valid ? (
              <View className="mt-5 gap-6">
                <View className="flex-row items-center gap-3">
                  <BrAvatar
                    name={creatorName}
                    avatarUrl={validation.creator?.avatarUrl}
                    size={48}
                  />
                  <View className="flex-1 gap-1">
                    <BrText variant="h2">{validation.order?.name}</BrText>
                    <BrText color={BR.ink2}>
                      {creatorName} · {participants}{" "}
                      {participants === 1 ? "person" : "people"}
                    </BrText>
                  </View>
                </View>
                {error && (
                  <BrText accessibilityRole="alert" color={BR.coralInk}>
                    {error}
                  </BrText>
                )}
                <BrButton
                  size="lg"
                  label={isLoggedIn ? "Join order" : "Sign in to join"}
                  loading={isJoining}
                  onPress={handleJoin}
                />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </DeliPage>
  );
}
