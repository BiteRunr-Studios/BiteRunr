const { withPodfile } = require("expo/config-plugins");

const marker = "# BiteRunr: force pod deployment targets for Xcode 27";
const anchor = /( {4}react_native_post_install\([\s\S]*?\n {4}\)\n)/;

// Some pods still ask for iOS versions that Xcode 27 no longer builds.
function raiseTargets(podfile) {
  if (podfile.includes(marker)) return podfile;
  if (!anchor.test(podfile))
    throw new Error("Check the Expo Podfile template before raising targets.");
  return podfile.replace(
    anchor,
    (hook) => `${hook}
    ${marker}
    deployment_target = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = deployment_target
      end
    end
`,
  );
}

module.exports = (config) =>
  withPodfile(config, (mod) => {
    mod.modResults.contents = raiseTargets(mod.modResults.contents);
    return mod;
  });
