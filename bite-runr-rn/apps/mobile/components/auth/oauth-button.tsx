import type React from "react";
import { useState, useCallback } from "react";
import { Alert, Platform } from "react-native";
import { BrButton } from "@/components/br";
import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { authClient } from "@/lib/auth-client";
import {
  appleCredentialNames,
  clearPendingAppleName,
  stashPendingAppleName,
} from "@/lib/apple-auth-helpers";
import { useAuth } from "@/lib/convex-auth-context";
import * as AppleAuthentication from "expo-apple-authentication";
import { BR } from "@/lib/br-theme";

type OAuthProvider = "google" | "apple";

type OAuthButtonProps = {
  provider: OAuthProvider;
  label?: string;
  disabled?: boolean;
  // Note: No onSuccess callback because signIn.social() opens a browser and returns
  // immediately. Actual OAuth completion happens via deep link callback, so consumers
  // should use auth context/state changes to react to successful authentication.
  onError?: (error: Error) => void;
};

export const OAuthButton: React.FC<OAuthButtonProps> = ({
  provider,
  label,
  disabled,
  onError,
}) => {
  const [loading, setLoading] = useState(false);
  const syncUser = useMutation(api.users.syncUser);
  const { refreshSession, pendingInvite } = useAuth();

  const defaultLabel =
    provider === "google" ? "Continue with Google" : "Continue with Apple";
  const iconName = provider === "google" ? "logo-google" : "logo-apple";
  const isDisabled = disabled || loading;

  const handleOAuthPress = useCallback(async () => {
    if (isDisabled) return;

    setLoading(true);
    try {
      if (provider === "apple" && Platform.OS === "ios") {
        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });

        if (!credential.identityToken) {
          throw new Error("Apple sign-in did not return an identity token.");
        }

        const appleName = appleCredentialNames(credential.fullName);
        if (appleName) {
          await stashPendingAppleName(appleName);
        }

        await authClient.signIn.social({
          provider,
          idToken: {
            token: credential.identityToken,
            // Forwarded by better-auth >= 1.5.5; harmless on 1.4.9.
            ...(appleName && {
              user: {
                name: {
                  firstName: appleName.firstName ?? "",
                  lastName: appleName.lastName ?? "",
                },
                email: credential.email ?? "",
              },
            }),
          },
        });

        if (appleName) {
          await refreshSession();
          for (let attempt = 0; attempt < 5; attempt++) {
            try {
              await syncUser({
                firstName: appleName.firstName,
                lastName: appleName.lastName,
              });
              await clearPendingAppleName();
              break;
            } catch (syncError) {
              if (attempt === 4) throw syncError;
              await new Promise((resolve) => setTimeout(resolve, 300));
              await refreshSession();
            }
          }
        }
        return;
      }

      // signIn.social() opens browser and returns immediately
      // The actual auth completion happens via deep link callback
      // User sync will be handled by the protected layout
      await authClient.signIn.social({
        provider,
        callbackURL: pendingInvite ? `/join/${pendingInvite}` : "/",
      });
      // Note: Code here runs BEFORE OAuth completes in the browser
      // The session and user sync are handled when the app receives the callback
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ERR_REQUEST_CANCELED"
      ) {
        return;
      }
      console.error(`${provider} OAuth error:`, error);
      const err = error instanceof Error ? error : new Error(String(error));
      onError?.(err);
      const providerName = provider === "google" ? "Google" : "Apple";
      Alert.alert(
        "Sign In Failed",
        `Unable to sign in with ${providerName}. Please try again.`,
      );
    } finally {
      setLoading(false);
    }
  }, [isDisabled, provider, onError, refreshSession, pendingInvite, syncUser]);

  return (
    <BrButton
      label={label ?? defaultLabel}
      onPress={handleOAuthPress}
      disabled={disabled}
      loading={loading}
      variant="ghost"
      size="lg"
      leftSlot={<Ionicons name={iconName} color={BR.ink} size={23} />}
    />
  );
};
