import { DeliPage } from "@/components/br/page";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";

import {
  BrButton,
  BrIconButton,
  BrInput,
  BrText,
  DeliCheck,
} from "@/components/br";
import {
  createFormHandlers,
  type FormState,
  getAuthErrorMessage,
  validateEmail,
} from "@/lib/auth-helpers";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/lib/convex-auth-context";
import { BR } from "@/lib/br-theme";

export default function EmailSignInScreen() {
  const { refreshSession } = useAuth();
  const [form, setForm] = useState<FormState>({
    email: { label: "Email", value: "", error: null, touched: false },
    password: { label: "Password", value: "", error: null, touched: false },
  });
  const { onChange, onBlur } = createFormHandlers(form, setForm);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const handleEmailSignIn = useCallback(async () => {
    const email = form.email?.value?.trim()?.toLowerCase();
    const password = form.password?.value;
    let hasError = false;
    const newForm = { ...form };

    if (!email) {
      const emailField = newForm.email;
      if (!emailField) return;
      newForm.email = {
        ...emailField,
        error: "Email is required",
        touched: true,
      };
      hasError = true;
    } else if (!validateEmail(email)) {
      const emailField = newForm.email;
      if (!emailField) return;
      newForm.email = {
        ...emailField,
        error: "Invalid email address",
        touched: true,
      };
      hasError = true;
    }
    if (!password) {
      const passwordField = newForm.password;
      if (!passwordField) return;
      newForm.password = {
        ...passwordField,
        error: "Password is required",
        touched: true,
      };
      hasError = true;
    }
    if (hasError || !email || !password) {
      setForm(newForm);
      return;
    }

    setLoading(true);
    try {
      const response = await authClient.signIn.email({
        email,
        password,
      });
      if (response.error) {
        throw new Error(response.error.message || "Sign in failed");
      }
      await refreshSession();
    } catch (error) {
      const errorResult = getAuthErrorMessage(error, "signIn");
      if (errorResult.field === "email") {
        setForm((prev) => ({
          ...prev,
          email: prev.email
            ? { ...prev.email, error: errorResult.message, touched: true }
            : prev.email,
        }));
      } else if (errorResult.field === "password") {
        setForm((prev) => ({
          ...prev,
          password: prev.password
            ? { ...prev.password, error: errorResult.message, touched: true }
            : prev.password,
        }));
      } else {
        Alert.alert("Sign In Error", errorResult.message);
      }
    } finally {
      setLoading(false);
    }
  }, [form, refreshSession]);

  return (
    <View className="flex-1" style={{ backgroundColor: BR.paper }}>
      <StatusBar style="dark" />
      <DeliPage>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1"
        >
          <ScrollView
            contentContainerClassName="px-[22px] pt-2 pb-8"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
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

            <BrText variant="h1" className="mt-7">
              Email sign-in
            </BrText>

            <View className="mt-6 gap-3">
              <BrInput
                value={form.email?.value}
                placeholder="Email"
                autoComplete="email"
                accessibilityLabel="Email"
                leftIcon="Mail"
                autoCapitalize="none"
                keyboardType="email-address"
                returnKeyType="next"
                errorMessage={form.email?.error}
                onChangeText={(v) => onChange("email", v)}
                onBlur={() => onBlur("email")}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              <BrInput
                ref={passwordRef}
                value={form.password?.value}
                placeholder="Password"
                leftIcon="Lock"
                autoComplete="current-password"
                accessibilityLabel="Password"
                secureTextEntry
                returnKeyType="done"
                errorMessage={form.password?.error}
                onChangeText={(v) => onChange("password", v)}
                onBlur={() => onBlur("password")}
                onSubmitEditing={handleEmailSignIn}
              />
            </View>

            <View className="mt-[18px]">
              <BrButton
                label="Sign in"
                onPress={handleEmailSignIn}
                loading={loading}
                size="lg"
              />
            </View>

            <View className="flex-row flex-wrap gap-2 justify-center items-center mt-4">
              <BrText color={BR.ink2}>No account?</BrText>
              <Pressable
                accessibilityRole="button"
                className="min-h-11 justify-center"
                onPress={() => router.push("/(auth)/sign-up")}
              >
                <BrText weight="semibold" color={BR.orangeDeep}>
                  Sign up
                </BrText>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </DeliPage>
    </View>
  );
}
