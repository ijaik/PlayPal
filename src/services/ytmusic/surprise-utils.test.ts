import { describe, expect, it } from "bun:test";
import type { HomeSection, Track } from "@/types/music";
import {
  extractPlaylistIds,
  extractSectionTracks,
  filterUnheardTracks,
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
  it("filters out excluded and duplicate tracks", () => {
    const excluded = new Set(["dl1", "hist1", "like1", "q1", "cur1", "sess1"]);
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