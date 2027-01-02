import { expect, test } from "bun:test";
import withPodDeploymentTarget from "../plugins/with-pod-deployment-target";

const { ios } = withPodDeploymentTarget({
  name: "BiteRunr",
  slug: "biterunr",
}).mods;
async function generate(contents) {
  const { modResults } = await ios.podfile({
    modRequest: {},
    modResults: { contents },
  });
  return modResults.contents;
}

test("prebuild raises every pod's deployment target once", async () => {
  const source = await generate(`  post_install do |installer|
    react_native_post_install(
      installer,
      config[:reactNativePath],
    )
  end
`);
  expect(source).toContain("IPHONEOS_DEPLOYMENT_TARGET");
  expect(source.indexOf("    )\n")).toBeLessThan(source.indexOf("# BiteRunr"));
  expect(await generate(source)).toBe(source);
});

test("an unfamiliar Podfile fails at prebuild", async () => {
  await expect(generate("target 'App' do\nend")).rejects.toThrow("Podfile");
});
