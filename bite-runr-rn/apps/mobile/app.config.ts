// app.config.ts
import path from "node:path";
import { config as loadDotenv } from "dotenv";
import type { ExpoConfig } from "expo/config";

// Shared with Convex and the guest web app.
loadDotenv({ path: path.resolve(__dirname, "../../.env.local") });

const SPLASH_IMAGE = "./assets/images/icon-no-bg.png";
const SPLASH_BACKGROUND = "#FFF5DC";
const SPLASH_IMAGE_WIDTH = 174;

const config: ExpoConfig = {
  name: "BiteRunr",
  owner: process.env.EXPO_OWNER,
  slug: "biterunr",
  version: "1.1.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "biterunr",
  userInterfaceStyle: "automatic",
  newArchEnabled: true,
  ios: {
    bundleIdentifier: process.env.EXPO_IOS_BUNDLE_IDENTIFIER,
    supportsTablet: true,
    usesAppleSignIn: process.env.EXPO_USES_APPLE_SIGN_IN === "true",
    appleTeamId: process.env.EXPO_IOS_APPLE_TEAM_ID,
    icon: {
      dark: "./assets/images/icon-dark.png",
      light: "./assets/images/icon.png",
    },
    splash: {
      image: SPLASH_IMAGE,
      resizeMode: "contain",
      backgroundColor: SPLASH_BACKGROUND,
    },
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#FF6A1F",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    icon: "./assets/images/icon.png",
    splash: {
      image: SPLASH_IMAGE,
      resizeMode: "contain",
      backgroundColor: SPLASH_BACKGROUND,
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    package: process.env.EXPO_ANDROID_PACKAGE,
  },
  web: {
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "./plugins/with-ios-scene",
    "./plugins/with-pod-deployment-target",
    "expo-asset",
    "expo-web-browser",
    "expo-router",
    "expo-apple-authentication",
    [
      "expo-build-properties",
      {
        ios: {
          ccacheEnabled: true,
        },
      },
    ],
    [
      "expo-splash-screen",
      {
        image: SPLASH_IMAGE,
        resizeMode: "contain",
        backgroundColor: SPLASH_BACKGROUND,
        imageWidth: SPLASH_IMAGE_WIDTH,
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "Allow $(PRODUCT_NAME) to access your photos to set your profile picture.",
      },
    ],
    [
      "expo-notifications",
      {
        icon: "./assets/images/notification-icon.png",
        color: "#FF6A1F",
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission:
          "Allow $(PRODUCT_NAME) to access your camera to scan QR codes for joining group orders.",
      },
    ],
    [
      "expo-speech-recognition",
      {
        microphonePermission:
          "Allow $(PRODUCT_NAME) to access your microphone so you can speak your order items.",
        speechRecognitionPermission:
          "Allow $(PRODUCT_NAME) to recognize your speech so you can add order items by voice.",
      },
    ],
    [
      "@stripe/stripe-react-native",
      {
        merchantIdentifier: "merchant.com.RunrStudios.BiteRunrRN",
        enableGooglePay: true,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: {
      projectId: process.env.EXPO_EAS_PROJECT_ID,
    },
  },
};

export default config;
