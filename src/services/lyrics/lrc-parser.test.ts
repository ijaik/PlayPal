/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from "./lrc-parser";
describe("PlayPal LRC & Lyrics Cleaning", () => {
  test("parses 2-digit and 3-digit millisecond LRC lines in sorted order", () => {
    const lrc = [
      "[ti:Kesariya]",
      "[00:15.20] Second line",
      "[00:08.50] First line",
      "[01:02.345] Third line",
      "[00:20.00][00:45.10] Chorus repeat",
      "[00:30.00]   ",
    ].join("\n");
    const lines = parseLrc(lrc);
    expect(lines).toEqual([
      { timeMs: 8_500, text: "First line" },
      { timeMs: 15_200, text: "Second line" },
      { timeMs: 20_000, text: "Chorus repeat" },
      { timeMs: 45_100, text: "Chorus repeat" },
      { timeMs: 62_345, text: "Third line" },
    ]);
  });
  test("strips noisy YouTube tags from track titles and artists", () => {
    expect(
      cleanTrackTitleForLyrics('Kesariya (From "Brahmastra") (Official Video)'),
    ).toBe("Kesariya");
    expect(cleanTrackTitleForLyrics("Tum Hi Ho [Lyrics] (feat. Arijit)")).toBe(
      "Tum Hi Ho",
    );
    expect(cleanArtistForLyrics("Arijit Singh - Topic")).toBe("Arijit Singh");
    expect(cleanArtistForLyrics("Pritam, Arijit Singh")).toBe("Pritam");
  });
});
