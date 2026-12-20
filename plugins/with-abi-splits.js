const { withAppBuildGradle } = require("expo/config-plugins");
const ABI_SPLITS_BLOCK = [
  "    def splitAbis = (findProperty('reactNativeArchitectures') ?: 'armeabi-v7a,arm64-v8a').toString().split(',').collect { it.trim() }.findAll { it }",
  "    def isReleaseTask = gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') }",
  "    splits {",
  "        abi {",
  "            enable isReleaseTask && splitAbis.size() > 1",
  "            reset()",
  "            include(splitAbis.toArray(new String[0]))",
  "            universalApk false",
  "        }",
  "    }",
].join("\n");
function injectAbiSplits(contents) {
  if (contents.includes("def splitAbis =")) return contents;
  return contents.replace(/android\s*\{/, `android {\n${ABI_SPLITS_BLOCK}`);
}
function withAbiSplits(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language === "groovy")
      mod.modResults.contents = injectAbiSplits(mod.modResults.contents);
    return mod;
  });
}
module.exports = withAbiSplits;