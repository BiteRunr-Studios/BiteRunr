import { DeliPage } from "@/components/br/page";
import Icon from "@/components/common/icon";
import { useAuth } from "@/lib/convex-auth-context";
import { authClient } from "@/lib/auth-client";
import { getAuthErrorMessage } from "@/lib/auth-helpers";
import { router, useLocalSearchParams } from "expo-router";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Pressable,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
  ScrollView,
} from "react-native";
import { BR, BR_FONT_STYLE } from "@/lib/br-theme";
import { BrButton, BrIconButton, BrText, DeliCheck } from "@/components/br";

const OTP_LENGTH = 6;
export default function VerifyOtpScreen() {
  const { setIsSigningUp, refreshSession } = useAuth();
  const params = useLocalSearchParams<{
    email: string;
    type: "sign-up";
    sendFailed?: string;
  }>();
  const email = params.email?.toLowerCase();

  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(
    params.sendFailed
      ? "Couldn’t send the code. Tap Resend to try again."
      : null,
  );
  const [resendCooldown, setResendCooldown] = useState(0);

  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handleVerify = useCallback(async () => {
    if (!email) {
      setError("Missing email address. Please start again.");
      return;
    }
    const otpCode = otp;
    if (otpCode.length !== OTP_LENGTH) {
      setError("Please enter the complete verification code");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await authClient.emailOtp.verifyEmail({
        email,
        otp: otpCode,
      });
      if (response.error)
        throw new Error(response.error.message || "Verification failed");
      await refreshSession();
      setIsSigningUp(false);
    } catch (err) {
      console.error("Verification error:", err);
      setError(getAuthErrorMessage(err, "verify").message);
    } finally {
      setLoading(false);
    }
  }, [otp, email, setIsSigningUp, refreshSession]);

  const handleResend = useCallback(async () => {
    if (!email) {
      setError("Missing email address. Please start again.");
      return;
    }
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      const response = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });
      if (response.error)
        throw new Error(response.error.message || "Failed to resend code");
      Alert.alert(
        "Code Sent",
        "A new verification code has been sent to your email.",
      );
      setResendCooldown(60);
      setOtp("");
      setError(null);
      inputRef.current?.focus();
    } catch {
      Alert.alert(
        "Error",
        "Failed to resend verification code. Please try again.",
      );
    } finally {
      setResending(false);
    }
  }, [email, resendCooldown, resending]);

  const verifyDisabled = loading || resending || otp.length !== OTP_LENGTH;
  const resendDisabled = resendCooldown > 0 || resending || loading;

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View className="flex-1" style={{ backgroundColor: BR.paper }}>
        <DeliPage>
          <View className="flex-1 px-6 pt-2">
            <View className="flex-row items-center gap-4">
              <BrIconButton
                name="ChevronLeft"
                accessibilityLabel="Back"
                onPress={() => router.back()}
              />
              <View className="flex-1">
                <DeliCheck />
              </View>
            </View>

            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              className="flex-1"
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerClassName="grow justify-center py-5"
              >
                <BrText variant="h1" className="mb-3">
                  Check your email
                </BrText>
                <BrText color={BR.ink2}>Enter the 6-digit code for</BrText>
                <BrText className="mb-7" weight="bold">
                  {email}
                </BrText>

                <TextInput
                  ref={inputRef}
                  autoFocus
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  accessibilityLabel="6-digit verification code"
                  keyboardType="number-pad"
                  value={otp}
                  placeholder="000000"
                  placeholderTextColor={BR.ink3}
                  onChangeText={(text) => {
                    setOtp(text.replace(/\D/g, "").slice(0, OTP_LENGTH));
                    setError(null);
                  }}
                  editable={!loading && !resending}
                  className="mb-4 h-16 rounded-xl border-2 text-center text-2xl"
                  style={[
                    BR_FONT_STYLE.monoBold,
                    {
                      letterSpacing: 8,
                      color: BR.ink,
                      backgroundColor: BR.card,
                      borderColor: error ? BR.coralInk : BR.orange,
                    },
                  ]}
                />

                {error && (
                  <View className="mb-4 flex-row items-center gap-1.5">
                    <Icon name="CircleAlert" size={13} color={BR.coralInk} />
                    <BrText
                      variant="meta"
                      className="flex-1"
                      color={BR.coralInk}
                    >
                      {error}
                    </BrText>
                  </View>
                )}

                <BrButton
                  label="Verify email"
                  onPress={handleVerify}
                  loading={loading}
                  disabled={verifyDisabled}
                  style={{ marginBottom: 20 }}
                />
                <View className="flex-row flex-wrap items-center justify-center gap-1">
                  <BrText color={BR.ink2}>Didn’t get the code?</BrText>
                  <Pressable
                    accessibilityRole="button"
                    className="min-h-11 justify-center"
                    onPress={handleResend}
                    disabled={resendDisabled}
                  >
                    <BrText
                      weight="bold"
                      color={resendDisabled ? BR.ink3 : BR.orangeDeep}
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : resending
                          ? "Sending…"
                          : "Resend"}
                    </BrText>
                  </Pressable>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        </DeliPage>
      </View>
    </TouchableWithoutFeedback>
  );
}
