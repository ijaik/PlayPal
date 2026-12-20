const fs = require("fs");
const path = require("path");
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require("expo/config-plugins");
const ICON_META_NAME = "expo.modules.audio.NOTIFICATION_ICON";
const DENSITIES = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"];
const ICON_NAME = "ic_stat_playpal";
const LEGACY_ICON_NAMES = ["media_session_service_notification_ic_music_note"];
function withNotificationIcon(config) {
  config = withDangerousMod(config, [
    "android",
    async (mod) => {
      const resDir = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "res",
      );
      const srcRoot = path.join(
        mod.modRequest.projectRoot,
        "assets",
        "images",
        "notification",
      );
      const xmlPath = path.join(resDir, "drawable", `${ICON_NAME}.xml`);
      if (fs.existsSync(xmlPath)) await fs.promises.unlink(xmlPath);
      for (const density of DENSITIES) {
        const dstDir = path.join(resDir, `drawable-${density}`);
        await fs.promises.mkdir(dstDir, { recursive: true });
        for (const legacy of LEGACY_ICON_NAMES) {
          const legacyPng = path.join(dstDir, `${legacy}.png`);
          if (fs.existsSync(legacyPng)) await fs.promises.unlink(legacyPng);
        }
        await fs.promises.copyFile(
          path.join(srcRoot, density, `${ICON_NAME}.png`),
          path.join(dstDir, `${ICON_NAME}.png`),
        );
      }
      return mod;
    },
  ]);
  config = withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(
      mod.modResults,
    );
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      application,
      ICON_META_NAME,
      "@drawable/ic_stat_playpal",
      "resource",
    );
    return mod;
  });
  return config;
}
module.exports = withNotificationIcon;