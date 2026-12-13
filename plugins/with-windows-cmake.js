const { withAppBuildGradle } = require('expo/config-plugins');
const CMAKE_BLOCK =
  "    if (System.getProperty('os.name').toLowerCase().contains('win')) {\n        externalNativeBuild {\n            cmake {\n                version = \"3.31.6\"\n            }\n        }\n    }";
function injectWindowsCmake(contents) {
  if (contents.includes('version = "3.31.6"')) {
    return contents;
  }
  return contents.replace(/android\s*\{/, `android {\n${CMAKE_BLOCK}`);
}
function withWindowsCmake(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language === 'groovy') {
      mod.modResults.contents = injectWindowsCmake(mod.modResults.contents);
    }
    return mod;
  });
}
module.exports = withWindowsCmake;
