// app/_layout.tsx
import React from "react";
import { Platform, StyleSheet, View, Text } from "react-native";
import { Stack, usePathname, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StripeProvider } from "@stripe/stripe-react-native";
import {
  ThemeProvider,
  DarkTheme,
  DefaultTheme,
  type Theme,
} from "@react-navigation/native";
import Toast, { type BaseToastProps } from "react-native-toast-message";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import {
  Fraunces_900Black,
  Fraunces_900Black_Italic,
} from "@expo-google-fonts/fraunces";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  DMSans_800ExtraBold,
} from "@expo-google-fonts/dm-sans";
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { NAV_THEME } from "@/lib/constants";
import { NATIVE_BACK } from "@/lib/native-back";
import { useColorScheme } from "@/lib/use-color-scheme";
import { ConvexReactClient } from "convex/react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { PostHogProvider, usePostHog } from "posthog-react-native";
import { AuthProvider, useAuth } from "@/lib/convex-auth-context";
import { authClient } from "@/lib/auth-client";
import Icon from "@/components/common/icon";
import AnimatedSplashScreen from "@/components/animated-splash-screen";
import "../global.css";

SplashScreen.preventAutoHideAsync().catch(() => {});

const LIGHT_THEME: Theme = { ...DefaultTheme, colors: NAV_THEME.light };
const DARK_THEME: Theme = { ...DarkTheme, colors: NAV_THEME.dark };

const APP_FONTS = {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  DMSans_800ExtraBold,
  Fraunces_900Black,
  Fraunces_900Black_Italic,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
};

const STACK_SCREEN_OPTIONS = {
  headerShown: false,
  freezeOnBlur: true,
} as const;
// VoiceOver reads the title on the back button of the next screen.
const PROTECTED_SCREEN_OPTIONS = { headerShown: false, title: "Home" } as const;
const AUTH_SCREEN_OPTIONS = {
  title: "Welcome",
  headerShown: false,
  animation: "fade" as const,
  animationTypeForReplace: "pop" as const,
};
const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  toastContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 4,
  },
  toastIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  toastSuccessBadge: {
    backgroundColor: "rgba(34,197,94,0.15)",
  },
  toastErrorBadge: {
    backgroundColor: "rgba(239,68,68,0.15)",
  },
  toastText: {
    fontSize: 14,
    fontFamily: "DMSans_600SemiBold",
    flex: 1,
  },
});

// Custom logger that filters out auth-related errors (they're handled in-app)
const convexLogger = {
  log: console.log,
  warn: console.warn,
  error: (message: string, ...args: unknown[]) => {
    // Filter out auth server errors - these are handled in the UI
    const msgStr = String(message).toLowerCase();
    const isAuthError =
      msgStr.includes("invalid password") ||
      msgStr.includes("invalid credentials");
    const isPossibleConfigError =
      msgStr.includes("invalid secret") || msgStr.includes("auth");

    if (isAuthError) {
      // User auth errors are handled in UI - suppress completely
      return;
    }
    if (isPossibleConfigError) {
      // Log in development to help debug config issues, suppress in production
      if (__DEV__) {
        console.debug("[Auth Debug]", message, ...args);
      }
      return;
    }
    console.error(message, ...args);
  },
  logVerbose: console.log,
};

function requireEnv(name: string, value: string | undefined) {
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

const convexUrl = requireEnv(
  "EXPO_PUBLIC_CONVEX_URL",
  process.env.EXPO_PUBLIC_CONVEX_URL,
);
const stripePublishableKey = requireEnv(
  "EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY,
);

const convex = new ConvexReactClient(convexUrl, {
  unsavedChangesWarning: false,
  logger: convexLogger,
});

// Analytics is optional — without a key the app runs with no tracking
const posthogApiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
const posthogHost =
  process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";

const POSTHOG_OPTIONS = {
  host: posthogHost,
  captureAppLifecycleEvents: true,
};

const POSTHOG_AUTOCAPTURE = {
  captureScreens: false,
  captureTouches: true,
};

// Ties PostHog events to the signed-in user; resets when signed out while
// still carrying an identity (sign-out in-app, or a session that expired
// while the app was closed) so events aren't attributed to the wrong user.
function PostHogUserIdentity() {
  const posthog = usePostHog();
  const { user, isReady, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const userEmail = user?.email;
  const userName = user?.name;
  const lastIdentifiedKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!posthog || !isReady || isLoading) return;
    let cancelled = false;
    void posthog.ready().then(() => {
      if (cancelled) return;
      if (userId) {
        const identityKey = `${userId}:${userEmail ?? ""}:${userName ?? ""}`;
        if (lastIdentifiedKeyRef.current === identityKey) {
          return;
        }
        lastIdentifiedKeyRef.current = identityKey;
        posthog.identify(userId, {
          email: userEmail ?? null,
          name: userName ?? null,
        });
      } else {
        lastIdentifiedKeyRef.current = null;
        if (posthog.getDistinctId() !== posthog.getAnonymousId()) {
          posthog.reset();
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [posthog, userId, userEmail, userName, isReady, isLoading]);

  return null;
}

// PostHog's built-in screen autocapture can't hook expo-router's hidden
// NavigationContainer, so capture screens from the router's own hooks.
// Screen name is the route pattern (stable across e.g. order ids); the
// concrete path is attached as a property.
function PostHogScreenTracker() {
  const posthog = usePostHog();
  const pathname = usePathname();
  const segments = useSegments();
  const screenName = segments.length > 0 ? `/${segments.join("/")}` : pathname;

  React.useEffect(() => {
    if (!posthog || !pathname) return;
    void posthog.screen(screenName, { pathname: screenName });
  }, [posthog, screenName, pathname]);

  return null;
}

function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  if (!posthogApiKey) return <>{children}</>;
  return (
    <PostHogProvider
      apiKey={posthogApiKey}
      options={POSTHOG_OPTIONS}
      autocapture={POSTHOG_AUTOCAPTURE}
    >
      <PostHogUserIdentity />
      <PostHogScreenTracker />
      {children}
    </PostHogProvider>
  );
}

function useToastConfig() {
  const { colorScheme } = useColorScheme();
  const theme = NAV_THEME[colorScheme];

  return React.useMemo(() => {
    const containerThemeStyle = {
      backgroundColor: theme.card,
      borderColor: theme.border,
      shadowOpacity: colorScheme === "dark" ? 0.4 : 0.08,
    };
    const textThemeStyle = { color: theme.text };

    return {
      success: (props: BaseToastProps) => (
        <View style={[styles.toastContainer, containerThemeStyle]}>
          <View style={[styles.toastIconBadge, styles.toastSuccessBadge]}>
            <Icon name="Check" size={16} color="#22c55e" />
          </View>
          <Text style={[styles.toastText, textThemeStyle]}>{props.text1}</Text>
        </View>
      ),
      error: (props: BaseToastProps) => (
        <View style={[styles.toastContainer, containerThemeStyle]}>
          <View style={[styles.toastIconBadge, styles.toastErrorBadge]}>
            <Icon name="X" size={16} color="#ef4444" />
          </View>
          <Text style={[styles.toastText, textThemeStyle]}>{props.text1}</Text>
        </View>
      ),
    };
  }, [colorScheme, theme]);
}

function RootToast() {
  const toastConfig = useToastConfig();
  return <Toast config={toastConfig} topOffset={60} />;
}

function RootSplashOverlay({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { isReady, isLoading } = useAuth();
  const [showSplash, setShowSplash] = React.useState(true);
  const hasHiddenNativeSplash = React.useRef(false);

  const handleSplashFirstFrame = React.useCallback(() => {
    if (hasHiddenNativeSplash.current) {
      return;
    }

    hasHiddenNativeSplash.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const handleSplashHidden = React.useCallback(() => {
    setShowSplash(false);
  }, []);

  if (!showSplash) {
    return null;
  }

  return (
    <AnimatedSplashScreen
      ready={isReady && !isLoading && fontsLoaded}
      onFirstFrame={handleSplashFirstFrame}
      onHidden={handleSplashHidden}
    />
  );
}

function RootAppShell({ fontsLoaded }: { fontsLoaded: boolean }) {
  return (
    <>
      <StatusBar style="dark" />
      <GestureHandlerRootView style={styles.root}>
        {/* iOS caches text widths when native tabs first mount. Measure with the bundled fonts. */}
        {fontsLoaded && (
          <Stack screenOptions={STACK_SCREEN_OPTIONS}>
            <Stack.Screen
              name="(protected)"
              options={PROTECTED_SCREEN_OPTIONS}
            />
            <Stack.Screen name="(auth)" options={AUTH_SCREEN_OPTIONS} />
            <Stack.Screen name="join/[code]" options={NATIVE_BACK} />
            <Stack.Screen name="split" options={NATIVE_BACK} />
          </Stack>
        )}
        <RootSplashOverlay fontsLoaded={fontsLoaded} />
      </GestureHandlerRootView>
      <RootToast />
    </>
  );
}

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);

  React.useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.classList.add("bg-background");
      // Toggle dark class based on color scheme
      if (colorScheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }
  }, [colorScheme]);

  return (
    <StripeProvider
      publishableKey={stripePublishableKey}
      merchantIdentifier="merchant.com.RunrStudios.BiteRunrRN"
    >
      <ConvexBetterAuthProvider client={convex} authClient={authClient}>
        <AuthProvider>
          <AnalyticsProvider>
            <ThemeProvider
              value={colorScheme === "dark" ? DARK_THEME : LIGHT_THEME}
            >
              <SafeAreaProvider>
                <RootAppShell fontsLoaded={fontsLoaded || !!fontError} />
              </SafeAreaProvider>
            </ThemeProvider>
          </AnalyticsProvider>
        </AuthProvider>
      </ConvexBetterAuthProvider>
    </StripeProvider>
  );
}
