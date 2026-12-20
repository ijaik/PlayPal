import { describe, expect, test } from "bun:test";
import {
  buildUpdateMessage,
  GITHUB_RELEASES_PAGE_URL,
  isNewerVersion,
  normalizeVersionTag,
  selectApkDownloadUrl,
} from "./release-utils";
describe("GitHub Release Update Helpers", () => {
  test("compares semver tags numerically including multi-digit and prereleases", () => {
    expect(normalizeVersionTag(" v1.2.3 ")).toBe("1.2.3");
    expect(isNewerVersion("v1.0.1", "1.0.0")).toBe(true);
    expect(isNewerVersion("v1.10.0", "1.2.0")).toBe(true);
    expect(isNewerVersion("v2.0.0", "1.9.9")).toBe(true);
    expect(isNewerVersion("v1.0.0", "1.0.0")).toBe(false);
    expect(isNewerVersion("v1.0.0", "1.0.1")).toBe(false);
    expect(isNewerVersion("v1.0.1", "1.0.1-beta.1")).toBe(true);
    expect(isNewerVersion("v1.0.1-beta.2", "1.0.1-beta.1")).toBe(true);
    expect(isNewerVersion("latest", "1.0.0")).toBe(false);
  });
  test("returns release page when multiple ABI APKs exist, direct link for one APK, and falls back for insecure URLs", () => {
    expect(
      selectApkDownloadUrl({
        html_url: "https://github.com/ijaik/PlayPal/releases/tag/v1.0.1",
        assets: [
          {
            name: "PlayPal-armeabi-v7a.apk",
            browser_download_url:
              "https://github.com/ijaik/PlayPal/releases/download/v1.0.1/PlayPal-armeabi-v7a.apk",
          },
          {
            name: "PlayPal-arm64-v8a.apk",
            browser_download_url:
              "https://github.com/ijaik/PlayPal/releases/download/v1.0.1/PlayPal-arm64-v8a.apk",
          },
        ],
      }),
    ).toEqual({
      url: "https://github.com/ijaik/PlayPal/releases/tag/v1.0.1",
      isDirectApk: false,
      multipleApks: true,
    });
    expect(
      selectApkDownloadUrl({
        html_url: "https://github.com/ijaik/PlayPal/releases/tag/v1.0.1",
        assets: [
          {
            name: "PlayPal-arm64-v8a.apk",
            browser_download_url:
              "https://github.com/ijaik/PlayPal/releases/download/v1.0.1/PlayPal-arm64-v8a.apk",
          },
        ],
      }),
    ).toEqual({
      url: "https://github.com/ijaik/PlayPal/releases/download/v1.0.1/PlayPal-arm64-v8a.apk",
      isDirectApk: true,
    });
    expect(
      selectApkDownloadUrl({
        html_url: "http://insecure.example.com/release",
        assets: [
          {
            name: "PlayPal.apk",
            browser_download_url: "http://insecure.example.com/app.apk",
          },
        ],
      }),
    ).toEqual({
      url: GITHUB_RELEASES_PAGE_URL,
      isDirectApk: false,
    });
  });
  test("formats readable release notes snippet without markdown clutter", () => {
    const msg = buildUpdateMessage(
      "v1.0.2",
      "1.0.0",
      "## What's New\n- Fixed **queue** drag\n- See [notes](https://example.com)",
    );
    expect(msg).toContain("PlayPal v1.0.2 is available (you have v1.0.0).");
    expect(msg).toContain("What's New");
    expect(msg).toContain("- Fixed queue drag");
    expect(msg).toContain("- See notes");
  });
});
