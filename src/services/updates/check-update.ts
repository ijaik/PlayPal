import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { fetchWithTimeout } from "@/lib/http";
import { isDeviceOffline } from "@/lib/network";
import { settingsStorage } from "@/services/storage/settings";
import { useUiStore } from "@/stores/use-ui-store";
import {
  buildUpdateMessage,
  GITHUB_RELEASES_API_URL,
  GITHUB_RELEASES_PAGE_URL,
  isNewerVersion,
  normalizeVersionTag,
  selectApkDownloadUrl,
  UPDATE_CHECK_COOLDOWN_MS,
  type GitHubReleasePayload,
} from "./release-utils";
type UpdateCheckOutcome =
  | { status: "skipped" }
  | { status: "none" }
  | { status: "up-to-date"; version: string }
  | { status: "update-available"; version: string; url: string }
  | { status: "error"; message: string };
export function getInstalledAppVersion(): string {
  return Constants.expoConfig?.version ?? "1.0.0";
}
let activeAutoCheck: Promise<UpdateCheckOutcome> | null = null;
let activeManualCheck: Promise<UpdateCheckOutcome> | null = null;
export async function openExternalUrl(
  url: string,
  fallbackMessage = `Download the latest APK manually at:\n${GITHUB_RELEASES_PAGE_URL}`,
): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    useUiStore.getState().showDialog({
      title: "Unable to Open Browser",
      message: fallbackMessage,
      confirmLabel: "OK",
    });
  }
}
async function runUpdateCheck(force: boolean): Promise<UpdateCheckOutcome> {
  const currentVersion = getInstalledAppVersion();
  if (!force) {
    if (await isDeviceOffline()) {
      return { status: "skipped" };
    }
    const lastCheckAt = settingsStorage.getLastUpdateCheckAt();
    if (Date.now() - lastCheckAt < UPDATE_CHECK_COOLDOWN_MS) {
      return { status: "skipped" };
    }
  }
  let dispose = () => {};
  try {
    const result = await fetchWithTimeout(GITHUB_RELEASES_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      timeoutMs: 8000,
    });
    dispose = result.dispose;
    const res = result.response;
    if (res.ok || res.status === 404)
      settingsStorage.setLastUpdateCheckAt(Date.now());
    if (res.status === 404) {
      if (force)
        useUiStore.getState().showToast({
          message: "No published APK releases were found on GitHub yet.",
          tone: "info",
        });
      return { status: "none" };
    }
    if (!res.ok) {
      const msg =
        res.status === 403
          ? "GitHub rate limit reached. Try again later."
          : `GitHub returned status ${res.status}.`;
      if (force)
        useUiStore.getState().showToast({ message: msg, tone: "error" });
      return { status: "error", message: msg };
    }
    const release = (await res.json()) as GitHubReleasePayload;
    if (release.draft || release.prerelease || !release.tag_name) {
      if (force)
        useUiStore.getState().showToast({
          message: `PlayPal v${currentVersion} is up to date.`,
          tone: "success",
        });
      return { status: "up-to-date", version: currentVersion };
    }
    const latestVersion = normalizeVersionTag(release.tag_name);
    if (!isNewerVersion(release.tag_name, currentVersion)) {
      if (force)
        useUiStore.getState().showToast({
          message: `PlayPal v${currentVersion} is the latest release.`,
          tone: "success",
        });
      return { status: "up-to-date", version: currentVersion };
    }
    if (!force && settingsStorage.getDismissedUpdateVersion() === latestVersion)
      return { status: "skipped" };
    const { url, isDirectApk, multipleApks } = selectApkDownloadUrl(release);
    const message =
      buildUpdateMessage(release.tag_name, currentVersion, release.body) +
      (multipleApks
        ? "\n\nChoose arm64-v8a for modern 64-bit phones or armeabi-v7a for older 32-bit phones."
        : "");
    useUiStore.getState().showDialog({
      title: `Update Available (v${latestVersion})`,
      message,
      cancelLabel: "Later",
      confirmLabel: isDirectApk
        ? "Download APK"
        : multipleApks
          ? "Choose APK"
          : "View Release",
      onCancel: () => {
        if (!force) settingsStorage.setDismissedUpdateVersion(latestVersion);
      },
      onConfirm: () => {
        void openExternalUrl(url);
      },
    });
    return { status: "update-available", version: latestVersion, url };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Timed out connecting to GitHub."
        : "Could not reach GitHub Releases.";
    if (force) useUiStore.getState().showToast({ message, tone: "error" });
    return { status: "error", message };
  } finally {
    dispose();
  }
}
export function checkAndPromptForUpdate(
  options: { force?: boolean } = {},
): Promise<UpdateCheckOutcome> {
  const force = Boolean(options.force);
  if (force) {
    if (activeManualCheck) return activeManualCheck;
    activeManualCheck = runUpdateCheck(true).finally(() => {
      activeManualCheck = null;
    });
    return activeManualCheck;
  }
  if (activeAutoCheck) return activeAutoCheck;
  activeAutoCheck = runUpdateCheck(false).finally(() => {
    activeAutoCheck = null;
  });
  return activeAutoCheck;
}
