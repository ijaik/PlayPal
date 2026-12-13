/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
  applyQueueReorder,
  buildUpcomingItems,
  isPreResolvedStreamFresh,
  shouldRetryPlayInMixMode,
} from "./queue-utils";
describe("PlayPal Queue Helpers", () => {
  test("reorders queue items while keeping queueIndex aligned with active track", () => {
    const tracks = ["a", "b", "c", "d"].map((id) => ({
      videoId: id,
      title: id,
      artists: [{ name: "A" }],
      artistNames: "A",
      durationSec: 180,
      durationText: "3:00",
      artworkUrl: "",
      artworkThumbUrl: "",
    }));
    const down = applyQueueReorder(tracks, 1, 0, 2);
    expect(down.queue.map((t) => t.videoId)).toEqual(["b", "c", "a", "d"]);
    expect(down.queueIndex).toBe(0);
    const up = applyQueueReorder(tracks, 1, 3, 0);
    expect(up.queue.map((t) => t.videoId)).toEqual(["d", "a", "b", "c"]);
    expect(up.queueIndex).toBe(2);
    const movedCurrent = applyQueueReorder(tracks, 1, 1, 3);
    expect(movedCurrent.queue.map((t) => t.videoId)).toEqual([
      "a",
      "c",
      "d",
      "b",
    ]);
    expect(movedCurrent.queueIndex).toBe(3);
    const noop = applyQueueReorder(tracks, 1, 1, 9);
    expect(noop.queueIndex).toBe(1);
    expect(noop.queue).toEqual(tracks);
  });
  test("builds bounded upcoming slice with repeat-all wrap without repeating current item", () => {
    const tracks = ["t0", "t1", "t2"].map((id) => ({
      videoId: id,
      title: id,
      artists: [{ name: "A" }],
      artistNames: "A",
      durationSec: 180,
      durationText: "3:00",
      artworkUrl: "",
      artworkThumbUrl: "",
    }));
    expect(
      buildUpcomingItems(tracks, 1, "off", 2).map((x) => x.queueIndex),
    ).toEqual([2]);
    expect(
      buildUpcomingItems(tracks, 1, "all", 2).map((x) => x.queueIndex),
    ).toEqual([2, 0]);
    expect(
      buildUpcomingItems(tracks, 1, "one", 2).map((x) => x.queueIndex),
    ).toEqual([2]);
  });
  test("validates pre-resolved stream freshness with safety buffer and offline bypass", () => {
    const base = {
      videoId: "v1",
      url: "https://example.com/a",
      mimeType: "audio/mp4",
      bitrate: 128000,
      isOffline: false,
      clientUsed: "NEWPIPE",
    };
    expect(isPreResolvedStreamFresh(undefined, 1_000_000, 300_000)).toBe(false);
    expect(
      isPreResolvedStreamFresh(
        { ...base, expiresAt: 1_400_000 },
        1_000_000,
        300_000,
      ),
    ).toBe(true);
    expect(
      isPreResolvedStreamFresh(
        { ...base, expiresAt: 1_200_000 },
        1_000_000,
        300_000,
      ),
    ).toBe(false);
    expect(
      isPreResolvedStreamFresh(
        { ...base, isOffline: true, expiresAt: 0 },
        1_000_000,
        300_000,
      ),
    ).toBe(true);
  });
  test("retries in mixWithOthers only when an active play attempt stays paused on a loaded track", () => {
    expect(
      shouldRetryPlayInMixMode({
        pendingPlay: true,
        interruptionMode: "doNotMixPersistent",
        playing: false,
        isBuffering: false,
        isLoaded: true,
        didJustFinish: false,
      }),
    ).toBe(true);
    expect(
      shouldRetryPlayInMixMode({
        pendingPlay: false,
        interruptionMode: "doNotMixPersistent",
        playing: false,
        isBuffering: false,
        isLoaded: true,
        didJustFinish: false,
      }),
    ).toBe(false);
    expect(
      shouldRetryPlayInMixMode({
        pendingPlay: true,
        interruptionMode: "mixWithOthers",
        playing: false,
        isBuffering: false,
        isLoaded: true,
        didJustFinish: false,
      }),
    ).toBe(false);
  });
});
