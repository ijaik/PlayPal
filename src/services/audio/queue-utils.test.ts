import { describe, expect, test } from "bun:test";
import {
  applyQueueReorder,
  buildUpcomingItems,
  computeEdgeAutoScrollDelta,
  computeTargetQueueIndex,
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
      buildUpcomingItems(tracks, 1, "off", 2).map((x) => x.videoId),
    ).toEqual(["t2"]);
    expect(
      buildUpcomingItems(tracks, 1, "all", 2).map((x) => x.videoId),
    ).toEqual(["t2", "t0"]);
    expect(
      buildUpcomingItems(tracks, 1, "one", 2).map((x) => x.videoId),
    ).toEqual(["t2"]);
    expect(buildUpcomingItems([], 0, "all", 2)).toEqual([]);
    expect(buildUpcomingItems([tracks[0]], 0, "all", 2)).toEqual([]);
    expect(buildUpcomingItems(tracks, 0, "all", 0)).toEqual([]);
  });
  test("validates pre-resolved stream freshness with safety buffer and offline bypass", () => {
    const base = {
      videoId: "v1",
      url: "https://example.com/a",
      mimeType: "audio/mp4",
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
  test("computes clamped edge auto-scroll delta and target index during queue drag", () => {
    expect(computeEdgeAutoScrollDelta(0, 400, 120, 600, 0.016)).toBeCloseTo(
      -520 * 0.016,
    );
    expect(computeEdgeAutoScrollDelta(4, 400, 3, 600, 0.05)).toBe(-3);
    expect(computeEdgeAutoScrollDelta(200, 400, 120, 600, 0.016)).toBe(0);
    expect(computeEdgeAutoScrollDelta(400, 400, 595, 600, 0.05)).toBe(5);
    expect(computeTargetQueueIndex(320, 64, 64, 20)).toBe(6);
    expect(computeTargetQueueIndex(-50, 0, 64, 20)).toBe(0);
    expect(computeTargetQueueIndex(9999, 300, 64, 20)).toBe(19);
    expect(computeTargetQueueIndex(0, 0, 0, 20)).toBe(0);
    expect(computeTargetQueueIndex(0, 0, 64, 1)).toBe(0);
    expect(computeEdgeAutoScrollDelta(0, 0, 100, 500, 0.016)).toBe(0);
    expect(computeEdgeAutoScrollDelta(0, 400, 100, 0, 0.016)).toBe(0);
    expect(computeEdgeAutoScrollDelta(0, 400, 100, 500, 0)).toBe(0);
  });
});
