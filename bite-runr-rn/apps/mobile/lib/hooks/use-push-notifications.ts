import { createContext, useEffect, useCallback } from "react";
import {
  Alert,
  AppState,
  InteractionManager,
  Linking,
  Platform,
} from "react-native";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/lib/convex-auth-context";

export const OrderAlertsContext = createContext<(() => Promise<void>) | null>(
  null,
);

// Configure how notifications are handled when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

type PushSession = {
  userId: string;
  email: string;
  // Set before registration is sent, so signing out can always undo it.
  token: string | null;
  registering: boolean;
};

// The account this device is registering for. It lives outside the hook so a
// remount still cleans up after the previous account.
let activeSession: PushSession | null = null;

export function usePushNotifications() {
  const { isLoggedIn, isReady, user } = useAuth();
  const registerToken = useMutation(api.pushNotifications.registerPushToken);
  const unregisterToken = useMutation(
    api.pushNotifications.unregisterPushToken,
  );
  const hasToken = useQuery(
    api.pushNotifications.hasToken,
    isReady && isLoggedIn && Device.isDevice && Platform.OS !== "web"
      ? {}
      : "skip",
  );
  const userId = isLoggedIn ? user?.id : undefined;
  const email = isLoggedIn ? user?.email : undefined;

  // Start a session per account and unregister the previous one on sign-out or
  // account switch. Convex runs a client's mutations in order, so this lands
  // after any registration still in flight. Keep this before the effect below.
  useEffect(() => {
    if (!isReady || activeSession?.userId === userId) return;
    const previous = activeSession;
    activeSession =
      userId && email
        ? { userId, email, token: null, registering: false }
        : null;
    if (previous?.token) {
      // Signed out by now, so the backend checks the owner by email instead
      unregisterToken({
        token: previous.token,
        ownerEmail: previous.email,
      }).catch(() => {});
    }
  }, [isReady, userId, email, unregisterToken]);

  // Ask only after a person chooses order alerts in Profile. Existing grants
  // can be registered silently once the navigation transition has finished.
  const enableAlerts = useCallback(async () => {
    const session = activeSession;
    if (!session || session.registering) return;
    session.registering = true;
    try {
      const permissions = await Notifications.getPermissionsAsync();
      if (session !== activeSession) return;
      if (!permissions.granted && !permissions.canAskAgain) {
        // Release first: the app can return before openSettings resolves
        session.registering = false;
        await Linking.openSettings();
        return;
      }
      const token = await registerForPushNotificationsAsync();
      if (!token || session !== activeSession) return;
      session.token = token;
      await registerToken({ token });
    } catch {
      if (session === activeSession) {
        Alert.alert("Couldn’t turn on alerts", "Please try again in a moment.");
      }
    } finally {
      session.registering = false;
    }
  }, [registerToken]);

  useEffect(() => {
    const session = activeSession;
    if (!isReady || !userId || !session || hasToken === undefined) return;
    let cancelled = false;
    async function syncToken(session: PushSession) {
      try {
        const token = await getExistingPushToken();
        if (!token || cancelled || session.registering) return;
        session.token = token;
        if (!hasToken) await registerToken({ token });
      } catch {
        // Tried again the next time the app becomes active
      }
    }
    const task = InteractionManager.runAfterInteractions(() => {
      void syncToken(session);
    });
    // Alerts may have been turned on in Settings while the app was away
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active" && !hasToken) void syncToken(session);
    });
    return () => {
      cancelled = true;
      task.cancel();
      listener.remove();
    };
  }, [isReady, userId, hasToken, registerToken]);

  useEffect(() => {
    if (!isReady || !isLoggedIn || !hasToken) return;
    const listener = Notifications.addNotificationResponseReceivedListener(
      (response) =>
        handleNotificationTap(response.notification.request.content.data),
    );
    return () => listener.remove();
  }, [isReady, isLoggedIn, hasToken]);

  return hasToken === false ? enableAlerts : null;
}

async function registerForPushNotificationsAsync(): Promise<string | null> {
  // Push notifications only work on physical devices
  if (!Device.isDevice) {
    console.log("Push notifications require a physical device");
    return null;
  }

  // Check/request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.log("Push notification permission not granted");
    return null;
  }

  return getPushToken();
}

// Get existing push token without requesting permissions (for returning users)
async function getExistingPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted" ? getPushToken() : null;
}

async function getPushToken(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId: projectId || undefined,
  });

  // Android-specific channel setup
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#4A90D9",
    });
  }

  return tokenData.data;
}

function handleNotificationTap(data: Record<string, unknown>) {
  const { type, orderId } = data;
  if (type === "friend_request") {
    router.push("/account/friends?tab=requests");
    return;
  }
  if (typeof orderId !== "string" || !/^[a-z0-9]+$/i.test(orderId)) return;
  switch (type) {
    case "group_order":
    case "order_join":
    case "orders_ready":
    case "order_update":
    case "runner_transferred":
    case "run_started":
    case "pickup_confirmed":
      router.push(`/order/${orderId}`);
      break;
    case "settlement_reminder":
    case "payment_confirmed":
      router.push({ pathname: "/order/my-settlement", params: { orderId } });
      break;
  }
}
