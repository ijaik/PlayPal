import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { fetchWithTimeout } from "@/lib/http";
import { isDeviceOffline } from "@/lib/network";
import { settingsStorage } from "@/services/storage/settings";
import { useUiStore } from "@/stores/use-ui-store";
import {
  buildUpdateMessage,
  GITHUB_RELEASES_API_URL,
  isNewerVersion,
  normalizeVersionTag,
  PLAYPAL_DOWNLOAD_URL,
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
let activeCheck: Promise<UpdateCheckOutcome> | null = null;
let activeCheckIsManual = false;
function notifyManualOutcome(outcome: UpdateCheckOutcome): void {
  const { showToast } = useUiStore.getState();
  if (outcome.status === "none")
    showToast({
      message: "No published APK releases were found on GitHub yet.",
      tone: "info",
    });
  else if (outcome.status === "up-to-date")
    showToast({
      message: `PlayPal v${outcome.version} is the latest release.`,
      tone: "success",
    });
  else if (outcome.status === "error")
    showToast({ message: outcome.message, tone: "error" });
}
export async function openExternalUrl(
  url: string,
  fallbackMessage = `Download the latest APK manually at:\n${PLAYPAL_DOWNLOAD_URL}`,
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
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `PlayPal/${currentVersion} (https://github.com/ijaik/PlayPal)`,
      },
      timeoutMs: 8000,
    });
    dispose = result.dispose;
    const res = result.response;
    if (res.ok || res.status === 404 || res.status === 403)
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
    const url = PLAYPAL_DOWNLOAD_URL;
    const message = buildUpdateMessage(
      release.tag_name,
      currentVersion,
      release.body,
    );
    useUiStore.getState().showDialog({
      title: `Update Available (v${latestVersion})`,
      message,
      cancelLabel: "Later",
      confirmLabel: "Download",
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
  if (activeCheck) {
    if (force && !activeCheckIsManual) {
      return activeCheck.then((outcome) => {
        if (outcome.status === "skipped")
          return checkAndPromptForUpdate({ force: true });
        notifyManualOutcome(outcome);
        return outcome;
      });
    }
    return activeCheck;
  }
  activeCheckIsManual = force;
  activeCheck = runUpdateCheck(force).finally(() => {
    activeCheck = null;
    activeCheckIsManual = false;
  });
  return activeCheck;
}
