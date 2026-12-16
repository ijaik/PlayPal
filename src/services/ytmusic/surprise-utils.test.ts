import { describe, expect, it } from "bun:test";
import type { HomeSection, Track } from "@/types/music";
import {
  buildExcludedTrackIds,
  extractPlaylistIds,
  extractSectionTracks,
  filterUnheardTracks,
  pickShuffledSurpriseQueue,
} from "./surprise-utils";
function makeTrack(videoId: string): Track {
  return {
    videoId,
    title: `Song ${videoId}`,
    artists: [{ name: "Artist" }],
    artistNames: "Artist",
    durationSec: 180,
    durationText: "3:00",
    artworkUrl: "",
  };
}
describe("Surprise discovery helpers", () => {
  it("excludes downloaded, liked, history, queue, and active tracks", () => {
    const excluded = buildExcludedTrackIds({
      downloadedTracks: [makeTrack("dl1")],
      recentHistory: [makeTrack("hist1")],
      likedTracks: [makeTrack("like1")],
      queue: [makeTrack("q1")],
      currentTrackId: "cur1",
      extraExcludedIds: ["sess1"],
    });
    const unheard = filterUnheardTracks(
      [
        makeTrack("dl1"),
        makeTrack("hist1"),
        makeTrack("like1"),
        makeTrack("q1"),
        makeTrack("cur1"),
        makeTrack("sess1"),
        makeTrack("fresh1"),
        makeTrack("fresh1"),
        makeTrack("fresh2"),
      ],
      excluded,
    );
    expect(unheard.map((t) => t.videoId)).toEqual(["fresh1", "fresh2"]);
  });
  it("builds a bounded surprise queue only from unheard candidates", () => {
    const excluded = new Set(["old1", "old2"]);
    const candidates = [
      makeTrack("old1"),
      makeTrack("new1"),
      makeTrack("old2"),
      makeTrack("new2"),
      makeTrack("new3"),
    ];
    const queue = pickShuffledSurpriseQueue(candidates, excluded, 2, () => 0);
    expect(queue).toHaveLength(2);
    expect(queue.every((t) => !excluded.has(t.videoId))).toBe(true);
    expect(pickShuffledSurpriseQueue([makeTrack("old1")], excluded)).toEqual([]);
  });
  it("extracts distinct tracks and clean playlist ids from sections", () => {
    const t1 = makeTrack("v1");
    const sections: HomeSection[] = [
      {
        id: "s1",
        title: "Quick Picks",
        layout: "tracks",
        items: [
          {
            id: "v1",
            kind: "song",
            title: t1.title,
            subtitle: t1.artistNames,
            artworkUrl: "",
            videoId: "v1",
            track: t1,
          },
          {
            id: "pl1",
            kind: "playlist",
            title: "Indie Mix",
            subtitle: "",
            artworkUrl: "",
            playlistId: "VLPL123",
          },
          {
            id: "pl2",
            kind: "playlist",
            title: "Indie Mix Dup",
            subtitle: "",
            artworkUrl: "",
            playlistId: "PL123",
          },
        ],
      },
    ];
    expect(extractSectionTracks(sections).map((t) => t.videoId)).toEqual(["v1"]);
    expect(extractPlaylistIds(sections)).toEqual(["PL123"]);
  });
});
