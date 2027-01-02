import { expect, test } from "bun:test";
import withIosScene from "../plugins/with-ios-scene";

const { ios } = withIosScene({ name: "BiteRunr", slug: "biterunr" }).mods;
async function generate(contents) {
  const { modResults } = await ios.appDelegate({
    modRequest: {},
    modResults: { language: "swift", contents },
  });
  return modResults.contents;
}

test("iOS registers the scene that owns Expo's window and preserves the generated launcher", async () => {
  const { modResults } = await ios.infoPlist({
    modRequest: {},
    modResults: {},
  });
  const scene = modResults.UIApplicationSceneManifest;
  expect(scene.UIApplicationSupportsMultipleScenes).toBe(false);
  const [config] =
    scene.UISceneConfigurations.UIWindowSceneSessionRoleApplication;
  const source = await generate(`    let delegate = ReactNativeDelegate()
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)`);
  expect(source).toContain(
    `class ${config.UISceneDelegateClassName.split(".").pop()}`,
  );
  expect(source).toContain("UIWindow(windowScene: scene)");
  expect(source).toContain("factory.startReactNative");
  expect(await generate(source)).toBe(source);
});

test("an unfamiliar Expo template fails at prebuild instead of producing a broken launcher", async () => {
  await expect(generate("class AppDelegate {}")).rejects.toThrow(
    "Expo AppDelegate template",
  );
});
