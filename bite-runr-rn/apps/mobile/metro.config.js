// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const { withNativeWind } = require("nativewind/metro");

const expoConfig = getDefaultConfig(__dirname);
// Expo watches workspace packages. The backend sits outside them.
expoConfig.watchFolders.push(path.resolve(__dirname, "../../convex"));

const config = withNativeWind(expoConfig, {
  input: "./global.css",
  configPath: "./tailwind.config.js",
});

config.resolver.unstable_enablePackageExports = true;

module.exports = config;
