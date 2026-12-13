import { describe, expect, test } from "bun:test";
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from "@/services/lyrics/lrcParser";
import {
  buildYouTubeMusicUrl,
  enhanceArtworkUrl,
  formatDuration,
  mapAlbumDetails,
  mapHomeSections,
  mapSearch,
  mapToMediaCard,
  mapToTrack,
  parseDurationText,
} from "@/services/ytmusic/mappers";
import {
  applyQueueReorder,
  buildUpcomingItems,
  classifyAudioInterruption,
  isPreResolvedStreamFresh,
} from "@/services/audio/queueUtils";
import {
  computeChunkByteRange,
  extractUrlExpiryMs,
  hasValidMediaHeader,
  parseContentRangeTotal,
  pickAudioFormat,
  pickCandidateFormats,
} from "@/services/ytmusic/streamUtils";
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
describe("Stream Resolver Helpers", () => {
  test("extracts expire timestamp in milliseconds from googlevideo URL", () => {
    const url =
      "https://rr1---sn.googlevideo.com/videoplayback?expire=1800000000&itag=140";
    expect(extractUrlExpiryMs(url)).toBe(1_800_000_000_000);
  });
  test("picks best audio/mp4 format by quality preference", () => {
    const formats = [
      {
        has_audio: false,
        has_video: true,
        mime_type: "video/mp4",
        bitrate: 1_000_000,
        url: "v",
      },
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/mp4",
        bitrate: 48_000,
        url: "low",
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
      {
        has_audio: true,
        has_video: false,
        mime_type: "audio/webm",
        bitrate: 160_000,
        url: "opus",
      },
    ];
    expect(pickAudioFormat(formats, "high")?.url).toBe("hi");
    expect(pickAudioFormat(formats, "medium")?.url).toBe("mid");
    expect(pickAudioFormat(formats, "saver")?.url).toBe("low");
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
    const chunkedCandidates = pickCandidateFormats(
      adaptive,
      progressive,
      "high",
      false,
    );
    expect(chunkedCandidates.map((c) => c.url)).toEqual([
      "m4a",
      "opus",
      "itag18",
    ]);
    const directCandidates = pickCandidateFormats(
      adaptive,
      progressive,
      "high",
      true,
    );
    expect(directCandidates.map((c) => c.url)).toEqual([
      "itag18",
      "m4a",
      "opus",
    ]);
    const audioOnlyCandidates = pickCandidateFormats(
      adaptive,
      progressive,
      "high",
      true,
      new Set(["video/mp4"]),
    );
    expect(audioOnlyCandidates.map((c) => c.url)).toEqual(["m4a", "opus"]);
    const trackPriorityCandidates = pickCandidateFormats(
      [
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
      [],
      "high",
      false,
    );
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
});
describe("YouTube Music Mappers & Branding Helpers", () => {
  test("upgrades thumbnail resolution and formats durations", () => {
    expect(
      enhanceArtworkUrl(
        "https://lh3.googleusercontent.com/abc=w120-h120-l90-rj",
        544,
      ),
    ).toContain("=w544-h544-l90-rj");
    expect(formatDuration(268)).toBe("4:28");
    expect(formatDuration(3661)).toBe("1:01:01");
    expect(parseDurationText("4:28")).toBe(268);
  });
  test("maps MusicResponsiveListItem and MusicTwoRowItem safely", () => {
    const track = mapToTrack({
      id: "NJAv_7lHUIU",
      title: "Kesariya",
      item_type: "song",
      artists: [{ name: "Arijit Singh", channel_id: "UC123" }],
      album: { id: "MPRE1", name: "Brahmastra" },
      duration: { text: "4:28", seconds: 268 },
      thumbnail: {
        contents: [
          { url: "https://lh3.googleusercontent.com/x=w120-h120", width: 120 },
        ],
      },
    });
    expect(track?.videoId).toBe("NJAv_7lHUIU");
    expect(track?.artistNames).toBe("Arijit Singh");
    expect(track?.artworkUrl).toContain("=w544-h544");
    const card = mapToMediaCard({
      id: "VLRD123",
      item_type: "playlist",
      title: { toString: () => "90s Bollywood" },
      subtitle: { toString: () => "Curated mix" },
      thumbnail: [
        { url: "https://lh3.googleusercontent.com/y=w200-h200", width: 200 },
      ],
      endpoint: { payload: { browseId: "VLRD123" } },
    });
    expect(card?.kind).toBe("playlist");
    expect(card?.playlistId).toBe("VLRD123");
    const sections = mapHomeSections([
      { type: "MusicTastebuilderShelf" },
      {
        type: "MusicCarouselShelf",
        header: { title: { toString: () => "Quick picks" } },
        contents: [
          {
            id: "abc123",
            item_type: "song",
            title: "Song One",
            artists: [{ name: "Artist A" }],
            duration: { text: "3:15", seconds: 195 },
            thumbnail: [],
          },
        ],
      },
    ]);
    expect(sections).toHaveLength(1);
    expect(sections[0].layout).toBe("tracks");
    const searchRes = mapSearch({
      songs: {
        contents: [
          { id: "v1", title: "Track 1", artists: [{ name: "A1" }] },
          { id: "v1", title: "Track 1 Duplicate", artists: [{ name: "A1" }] },
        ],
      },
    });
    expect(searchRes.tracks).toHaveLength(1);
    const albumRes = mapAlbumDetails("MPRE1", {
      header: {
        title: { toString: () => "Test Album" },
        author: { name: "Pritam", channel_id: "UC99" },
        thumbnails: [
          { url: "https://lh3.googleusercontent.com/z=w120-h120", width: 120 },
        ],
      },
      contents: [{ id: "v2", title: "Track 2" }],
    });
    expect(albumRes.tracks[0].artistNames).toBe("Pritam");
    expect(albumRes.tracks[0].artworkUrl).toContain("=w640-h640");
  });
});
describe("PlayPal Multi-Artist, Share & Queue Helpers", () => {
  test("extracts multiple distinct artist IDs from channel_id and endpoint browseId", () => {
    const track = mapToTrack({
      id: "I94fhjQ-U30",
      title: "Test Duet",
      artists: [
        { name: "Pritam", channel_id: "UC_PRITAM" },
        {
          name: "Arijit Singh",
          endpoint: { payload: { browseId: "UC_ARIJIT" } },
        },
        { name: "Pritam", channel_id: "UC_PRITAM" },
      ],
    });
    expect(track?.artists).toEqual([
      { id: "UC_PRITAM", name: "Pritam" },
      { id: "UC_ARIJIT", name: "Arijit Singh" },
    ]);
    expect(track?.artistNames).toBe("Pritam, Arijit Singh");
  });
  test("formats shareable YouTube Music URL for a track ID", () => {
    expect(buildYouTubeMusicUrl("I94fhjQ-U30")).toBe(
      "https://music.youtube.com/watch?v=I94fhjQ-U30",
    );
  });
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
  test("classifies call vs external media interruptions without masking active calls", () => {
    expect(classifyAudioInterruption(true, true)).toBe("call");
    expect(classifyAudioInterruption(true, false)).toBe("call");
    expect(classifyAudioInterruption(false, true)).toBe("media");
    expect(classifyAudioInterruption(false, false)).toBe("none");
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
});
