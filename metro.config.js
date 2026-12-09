const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// Required by youtubei.js and uniwind/culori package exports
config.resolver.unstable_enablePackageExports = true;

module.exports = withUniwindConfig(config, {
  cssEntryFile: './src/global.css',
  extraThemes: ['amoled'],
  dtsFile: './src/uniwind-types.d.ts',
});
