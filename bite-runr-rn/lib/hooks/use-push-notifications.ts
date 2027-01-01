import { createContext, useEffect, useRef, useState, useCallback } from "react";
import { Alert, InteractionManager, Linking, Platform } from "react-native";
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

export function usePushNotifications() {
  const { isLoggedIn, isReady } = useAuth();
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

  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const isRegistering = useRef(false);
  // Ask only after a person chooses order alerts in Profile. Existing grants
  // can be registered silently once the navigation transition has finished.
  const enableAlerts = useCallback(async () => {
    if (isRegistering.current) return;
    isRegistering.current = true;
    try {
      const permissions = await Notifications.getPermissionsAsync();
      if (!permissions.granted && !permissions.canAskAgain) {
        await Linking.openSettings();
        return;
      }
      const token = await registerForPushNotificationsAsync();
      if (token) {
        await registerToken({ token });
        setExpoPushToken(token);
      }
    } catch {
      Alert.alert("Couldn’t turn on alerts", "Please try again in a moment.");
    } finally {
      isRegistering.current = false;
    }
  }, [registerToken]);

  useEffect(() => {
    if (!isReady || !isLoggedIn || hasToken === undefined || expoPushToken)
      return;
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      void getExistingPushToken()
        .then(async (token) => {
          if (!token || cancelled || isRegistering.current) return;
          if (!hasToken) await registerToken({ token });
          if (!cancelled) setExpoPushToken(token);
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [isReady, isLoggedIn, hasToken, expoPushToken, registerToken]);

  useEffect(() => {
    if (!isReady || !isLoggedIn || !hasToken) return;
    const listener = Notifications.addNotificationResponseReceivedListener(
      (response) =>
        handleNotificationTap(response.notification.request.content.data),
    );
    return () => listener.remove();
  }, [isReady, isLoggedIn, hasToken]);

  // Unregister token on logout
  useEffect(() => {
    if (isReady && !isLoggedIn && expoPushToken) {
      // Pass the token so the backend can clean up without auth
      unregisterToken({ token: expoPushToken }).catch(() => {});
      setExpoPushToken(null);
      isRegistering.current = false;
    }
  }, [isReady, isLoggedIn, unregisterToken, expoPushToken]);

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

  // Get the Expo push token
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

// Get existing push token without requesting permissions (for returning users)
async function getExistingPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return null;

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: projectId || undefined,
    });
    return tokenData.data;
  } catch {
    return null;
  }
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
