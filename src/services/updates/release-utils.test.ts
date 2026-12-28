import { describe, expect, test } from "bun:test";
import {
  buildUpdateMessage,
  isNewerVersion,
  normalizeVersionTag,
  PLAYPAL_DOWNLOAD_URL,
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
  test("points download redirects to the PlayPal website download section", () => {
    expect(PLAYPAL_DOWNLOAD_URL).toBe(
      "https://ijaik.github.io/PlayPal/#download",
    );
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
