const { withAppDelegate, withInfoPlist } = require("expo/config-plugins");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const manifest = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      {
        UISceneConfigurationName: "BiteRunr",
        UISceneDelegateClassName:
          "$(PRODUCT_MODULE_NAME).BiteRunrSceneDelegate",
      },
    ],
  },
};

// Expo SDK 54 starts React Native before UIKit connects a window scene.
// Keep Expo's generated factory and subscriber setup together, but run it
// when the scene and any cold-start link are available.
function addScene(source) {
  const marker = "// BiteRunr scene lifecycle";
  if (source.includes(marker)) return source;
  const start = "    let delegate = ReactNativeDelegate()";
  const window = "UIWindow(frame: UIScreen.main.bounds)";
  if (!source.includes(start) || !source.includes(window)) {
    throw new Error(
      "Check the Expo AppDelegate template before adding UIScene support.",
    );
  }
  const scene = readFileSync(
    join(__dirname, "BiteRunrSceneDelegate.swift"),
    "utf8",
  );
  return (
    source
      .replace(
        start,
        `    ${marker}
    pendingLaunchOptions = launchOptions ?? [:]
    return true
  }

  var pendingLaunchOptions: [UIApplication.LaunchOptionsKey: Any] = [:]

  func startApp(in scene: UIWindowScene, launchOptions: [UIApplication.LaunchOptionsKey: Any]) -> Bool {
    let application = UIApplication.shared
${start}`,
      )
      .replace(window, "UIWindow(windowScene: scene)") +
    "\n" +
    scene
  );
}

module.exports = function withIosScene(config) {
  withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationSceneManifest = manifest;
    return mod;
  });
  return withAppDelegate(config, (mod) => {
    mod.modResults.contents = addScene(mod.modResults.contents);
    return mod;
  });
};
