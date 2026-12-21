import { describe, expect, test } from "bun:test";
import { formatTrackCount } from "./format";
describe("formatTrackCount", () => {
  test("pluralizes singular and plural counts cleanly", () => {
    expect(formatTrackCount(0)).toBe("0 songs");
    expect(formatTrackCount(1)).toBe("1 song");
    expect(formatTrackCount(5)).toBe("5 songs");
    expect(formatTrackCount(1, "track")).toBe("1 track");
    expect(formatTrackCount(2, "track")).toBe("2 tracks");
  });
});
