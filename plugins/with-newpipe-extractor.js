const {
  withAppBuildGradle,
  withProjectBuildGradle,
} = require("expo/config-plugins");
const DESUGAR_DEP = "com.android.tools:desugar_jdk_libs_nio:2.1.5";
const JITPACK_MAVEN = "maven { url = 'https://jitpack.io' }";
function injectAndroidDesugaring(contents) {
  let updated = contents;
  if (!updated.includes("coreLibraryDesugaringEnabled")) {
    if (/compileOptions\s*\{/.test(updated)) {
      updated = updated.replace(
        /compileOptions\s*\{/,
        "compileOptions {\n        coreLibraryDesugaringEnabled = true",
      );
    } else if (/android\s*\{/.test(updated)) {
      updated = updated.replace(
        /android\s*\{/,
        "android {\n    compileOptions {\n        coreLibraryDesugaringEnabled = true\n        sourceCompatibility = JavaVersion.VERSION_17\n        targetCompatibility = JavaVersion.VERSION_17\n    }",
      );
    }
  }
  if (!updated.includes(DESUGAR_DEP)) {
    updated = updated.replace(
      /dependencies\s*\{/,
      `dependencies {\n    coreLibraryDesugaring "${DESUGAR_DEP}"`,
    );
  }
  return updated;
}
function ensureJitPackRepository(contents) {
  if (contents.includes("jitpack.io")) {
    return contents;
  }
  const allProjectsRe = /(allprojects\s*\{[\s\S]*?repositories\s*\{)/;
  if (allProjectsRe.test(contents)) {
    return contents.replace(allProjectsRe, `$1\n        ${JITPACK_MAVEN}`);
  }
  return contents;
}
function withNewPipeExtractor(config) {
  config = withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language === "groovy") {
      mod.modResults.contents = injectAndroidDesugaring(
        mod.modResults.contents,
      );
    }
    return mod;
  });
  config = withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.language === "groovy") {
      mod.modResults.contents = ensureJitPackRepository(
        mod.modResults.contents,
      );
    }
    return mod;
  });
  return config;
}
module.exports = withNewPipeExtractor;