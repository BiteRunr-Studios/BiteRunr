import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/convex-auth-context";
import { Redirect, Stack } from "expo-router";
import { useMutation } from "convex/react";
import { BR } from "@/lib/br-theme";
import { NATIVE_BACK } from "@/lib/native-back";
import { api } from "@/convex/_generated/api";
import {
  clearPendingAppleName,
  getPendingAppleName,
} from "@/lib/apple-auth-helpers";
import {
  OrderAlertsContext,
  usePushNotifications,
} from "@/lib/hooks/use-push-notifications";

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

export default function ProtectedLayout() {
  const { isReady, isLoading, isLoggedIn, refreshSession } = useAuth();
  const syncUser = useMutation(api.users.syncUser);
  const hasSynced = useRef(false);

  const enableAlerts = usePushNotifications();

  // Sync user when entering protected area (handles OAuth callback)
  useEffect(() => {
    async function syncOnEntry() {
      if (isReady && isLoggedIn && !hasSynced.current) {
        hasSynced.current = true;
        try {
          // Refresh session to ensure Convex has the latest auth token
          await refreshSession();
          const pendingAppleName = await getPendingAppleName();
          // Sync user to app's users table (creates if doesn't exist)
          await syncUser({
            ...(pendingAppleName?.firstName && {
              firstName: pendingAppleName.firstName,
            }),
            ...(pendingAppleName?.lastName !== undefined && {
              lastName: pendingAppleName.lastName,
            }),
          });
          if (pendingAppleName) {
            await clearPendingAppleName();
          }
        } catch (error) {
          console.error("Error syncing user on protected entry:", error);
          // Reset flag so we can retry
          hasSynced.current = false;
        }
      }
    }
    syncOnEntry();
  }, [isReady, isLoggedIn, refreshSession, syncUser]);

  // The splash covers initial session resolution. Avoid subscribing to private
  // order data while a guest is waiting for the welcome screen.
  if (!isReady || isLoading) return null;
  if (!isLoggedIn) return <Redirect href="/(auth)/sign-in" />;

  return (
    <OrderAlertsContext.Provider value={enableAlerts}>
      {/* One flat stack, so every screen has something native to go back to. */}
      <Stack
        screenOptions={{
          ...NATIVE_BACK,
          freezeOnBlur: true,
          contentStyle: { backgroundColor: BR.paper },
        }}
      >
        <Stack.Screen
          name="(tabs)"
          options={{ headerShown: false, title: "Home" }}
        />
      </Stack>
    </OrderAlertsContext.Provider>
  );
}
