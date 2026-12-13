/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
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
} from "./mappers";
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
  test("extracts multiple distinct artist IDs and share URL", () => {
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
    expect(buildYouTubeMusicUrl("I94fhjQ-U30")).toBe(
      "https://music.youtube.com/watch?v=I94fhjQ-U30",
    );
  });
});
