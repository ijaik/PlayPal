import { describe, expect, test } from "bun:test";
import {
  computeChunkByteRange,
  extractUrlExpiryMs,
  hasValidMediaHeader,
  parseContentRangeTotal,
  pickCandidateFormats,
} from "./stream-utils";
describe("Stream Resolver Helpers", () => {
  test("extracts expire timestamp in milliseconds from googlevideo URL", () => {
    const url =
      "https://rr1---sn.googlevideo.com/videoplayback?expire=1800000000&itag=140";
    expect(extractUrlExpiryMs(url)).toBe(1_800_000_000_000);
  });
  test("orders candidate formats for chunked and direct modes and computes byte ranges", () => {
    const adaptive = [
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 128_000,
        url: "m4a",
      },
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/webm",
        bitrate: 160_000,
        url: "opus",
      },
    ];
    const progressive = [
      {
        has_audio: true,
        has_video: true,
        mime_type: "video/mp4",
        bitrate: 96_000,
        url: "itag18",
      },
    ];
    const chunkedCandidates = pickCandidateFormats({
      adaptiveFormats: adaptive,
      progressiveFormats: progressive,
      quality: "high",
    });
    expect(chunkedCandidates.map((c) => c.url)).toEqual([
      "m4a",
      "opus",
      "itag18",
    ]);
    const audioOnlyCandidates = pickCandidateFormats({
      adaptiveFormats: adaptive,
      progressiveFormats: progressive,
      quality: "high",
      excludeMimePrefixes: new Set(["video/mp4"]),
    });
    expect(audioOnlyCandidates.map((c) => c.url)).toEqual(["m4a", "opus"]);
    const trackPriorityCandidates = pickCandidateFormats({
      adaptiveFormats: [
        {
          has_audio: true,
          has_video: false,
          mime_type: "audio/mp4",
          bitrate: 256_000,
          url: "dubbed",
          isOriginalTrack: false,
        },
        {
          has_audio: true,
          has_video: false,
          mime_type: "audio/webm",
          bitrate: 128_000,
          url: "origOpus",
          isOriginalTrack: true,
        },
        {
          has_audio: true,
          has_video: false,
          mime_type: "audio/mp4",
          bitrate: 128_000,
          url: "origM4a",
          isOriginalTrack: true,
        },
      ],
      progressiveFormats: [],
      quality: "high",
    });
    expect(trackPriorityCandidates.map((c) => c.url)).toEqual([
      "origM4a",
      "origOpus",
      "dubbed",
    ]);
    expect(
      hasValidMediaHeader(
        new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]),
        "audio/mp4",
      ),
    ).toBe(true);
    expect(
      hasValidMediaHeader(
        new Uint8Array([60, 104, 116, 109, 108, 62, 0, 0]),
        "video/mp4",
      ),
    ).toBe(false);
    expect(
      hasValidMediaHeader(
        new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]),
        "audio/webm",
      ),
    ).toBe(true);
    expect(parseContentRangeTotal("bytes 0-524287/4343026")).toBe(4_343_026);
    expect(parseContentRangeTotal(null)).toBe(0);
    expect(computeChunkByteRange(0, 524_288, 4_343_026)).toEqual({
      start: 0,
      end: 524_287,
    });
    expect(computeChunkByteRange(4_194_304, 524_288, 4_343_026)).toEqual({
      start: 4_194_304,
      end: 4_343_025,
    });
  });
  test("orders medium and saver tiers and falls back on malformed expire URL", () => {
    const formats = [
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 32_000,
        url: "tiny",
      },
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 64_000,
        url: "saver",
      },
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 128_000,
        url: "mid",
      },
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 256_000,
        url: "hi",
      },
    ];
    expect(
      pickCandidateFormats({
        adaptiveFormats: formats,
        progressiveFormats: [],
        quality: "medium",
      }).map((f) => f.url),
    ).toEqual(["mid", "hi", "saver", "tiny"]);
    expect(
      pickCandidateFormats({
        adaptiveFormats: formats,
        progressiveFormats: [],
        quality: "saver",
      }).map((f) => f.url),
    ).toEqual(["saver", "mid", "hi", "tiny"]);
    const before = Date.now();
    expect(extractUrlExpiryMs("not a valid url")).toBeGreaterThan(before);
    expect(
      extractUrlExpiryMs("https://example.com/videoplayback?expire=bad"),
    ).toBeGreaterThan(before);
  });
});
