import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/lib/convex-auth-context";
import { NATIVE_BACK } from "@/lib/native-back";

export default function AuthLayout() {
  const { isReady, isLoggedIn, isLoading, isSigningUp, pendingInvite } =
    useAuth();

  // Redirect to protected area if already logged in (and auth is ready)
  // Don't redirect during sign-up flow or while still loading
  if (isReady && !isLoading && isLoggedIn && !isSigningUp) {
    return (
      <Redirect
        href={pendingInvite ? `/join/${pendingInvite}` : "/(protected)/(tabs)"}
      />
    );
  }

  // Always render the Stack to preserve navigation state.
  // Initial auth loading is now covered by the root splash.
  return <Stack screenOptions={{ ...NATIVE_BACK, freezeOnBlur: true }} />;
}
