import { DeliPage } from "@/components/br/page";
import { useState, useCallback, useRef } from "react";
import {
  View,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
  type TextInput,
  ScrollView,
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
  validateEmail,
  getAuthErrorMessage,
} from "@/lib/auth-helpers";
import { useAuth } from "@/lib/convex-auth-context";
import { authClient } from "@/lib/auth-client";
import { BR } from "@/lib/br-theme";

export default function SignUpScreen() {
  const { setIsSigningUp } = useAuth();
  const [form, setForm] = useState<FormState>({
    firstName: { label: "First name", value: "", error: null, touched: false },
    lastName: { label: "Last name", value: "", error: null, touched: false },
    email: { label: "Email", value: "", error: null, touched: false },
    password: { label: "Password", value: "", error: null, touched: false },
  });
  const { onChange, onBlur } = createFormHandlers(form, setForm);
  const [loading, setLoading] = useState(false);

  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const handleSignUp = useCallback(async () => {
    const firstName = form.firstName?.value?.trim();
    const lastName = form.lastName?.value?.trim();
    const email = form.email?.value?.trim().toLowerCase();
    const password = form.password?.value;

    let hasError = false;
    const newForm = { ...form };

    if (!firstName) {
      const firstNameField = newForm.firstName;
      if (!firstNameField) return;
      newForm.firstName = {
        ...firstNameField,
        error: "First name is required",
        touched: true,
      };
      hasError = true;
    }
    if (!lastName) {
      const lastNameField = newForm.lastName;
      if (!lastNameField) return;
      newForm.lastName = {
        ...lastNameField,
        error: "Last name is required",
        touched: true,
      };
      hasError = true;
    }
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
    } else if (password.length < 8) {
      const passwordField = newForm.password;
      if (!passwordField) return;
      newForm.password = {
        ...passwordField,
        error: "Must be at least 8 characters",
        touched: true,
      };
      hasError = true;
    }

    if (hasError || !firstName || !lastName || !email || !password) {
      setForm(newForm);
      return;
    }

    setLoading(true);
    setIsSigningUp(true);
    try {
      const response = await authClient.signUp.email({
        email,
        password,
        name: `${firstName} ${lastName}`.trim(),
      });
      if (response.error) {
        throw new Error(response.error.message || "Failed to create account");
      }
      const otp = await authClient.emailOtp
        .sendVerificationOtp({
          email,
          type: "email-verification",
        })
        .catch(() => null);
      router.push({
        pathname: "/(auth)/verify-otp",
        params: {
          email,
          type: "sign-up",
          ...(!otp || otp.error ? { sendFailed: "1" } : {}),
        },
      });
    } catch (error) {
      setIsSigningUp(false);
      const errorResult = getAuthErrorMessage(error, "signUp");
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
        Alert.alert("Sign Up Error", errorResult.message);
      }
    } finally {
      setLoading(false);
    }
  }, [form, setIsSigningUp]);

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
              Create account
            </BrText>

            <View className="mt-6 gap-3">
              <View className="flex-row gap-2.5">
                <View className="flex-1">
                  <BrInput
                    value={form.firstName?.value}
                    placeholder="First name"
                    accessibilityLabel="First name"
                    autoCapitalize="words"
                    returnKeyType="next"
                    errorMessage={form.firstName?.error}
                    onChangeText={(v) => onChange("firstName", v)}
                    onBlur={() => onBlur("firstName")}
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                  />
                </View>
                <View className="flex-1">
                  <BrInput
                    ref={lastNameRef}
                    value={form.lastName?.value}
                    placeholder="Last name"
                    accessibilityLabel="Last name"
                    autoCapitalize="words"
                    returnKeyType="next"
                    errorMessage={form.lastName?.error}
                    onChangeText={(v) => onChange("lastName", v)}
                    onBlur={() => onBlur("lastName")}
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </View>
              </View>

              <BrInput
                ref={emailRef}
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
                placeholder="Password (8+ chars)"
                leftIcon="Lock"
                autoComplete="new-password"
                accessibilityLabel="Password"
                secureTextEntry
                returnKeyType="done"
                errorMessage={form.password?.error}
                onChangeText={(v) => onChange("password", v)}
                onBlur={() => onBlur("password")}
                onSubmitEditing={handleSignUp}
              />
            </View>

            <View className="mt-[18px]">
              <BrButton
                label="Create account"
                onPress={handleSignUp}
                loading={loading}
                size="lg"
              />
            </View>

            <View className="mt-4 flex-row flex-wrap items-center justify-center gap-2">
              <BrText color={BR.ink2}>Already have an account?</BrText>
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                className="min-h-11 justify-center"
              >
                <BrText weight="semibold" color={BR.orangeDeep}>
                  Sign in
                </BrText>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </DeliPage>
    </View>
  );
}
