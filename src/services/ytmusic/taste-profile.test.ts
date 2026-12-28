import { describe, expect, it } from "bun:test";
import type { FollowedArtist, Track } from "@/types/music";
import { buildTasteProfile, diversifySurpriseQueue } from "./taste-profile";
function makeTrack(
  videoId: string,
  artistId?: string,
  artistName = "Artist",
): Track {
  return {
    videoId,
    title: `Song ${videoId}`,
    artists: [{ id: artistId, name: artistName }],
    artistNames: artistName,
    durationSec: 180,
    durationText: "3:00",
    artworkUrl: "",
  };
}
describe("Taste-aware surprise helpers", () => {
  it("reports empty taste when library has no seeds", () => {
    expect(
      buildTasteProfile({
        followedArtists: [],
        likedTracks: [],
        recentHistory: [],
      }),
    ).toEqual({
      hasTaste: false,
      artistIds: [],
      seedTracks: [],
    });
  });
  it("weights liked, history, and followed-artist tracks and deduplicates ids", () => {
    const followedArtists: FollowedArtist[] = [
      {
        artistId: "UC_A",
        name: "Alpha",
        subtitle: "",
        artworkUrl: "",
        followedAt: 10,
      },
      {
        artistId: "UC_A",
        name: "Alpha",
        subtitle: "",
        artworkUrl: "",
        followedAt: 5,
      },
    ];
    const likedTracks = [
      makeTrack("t_both", "UC_A", "Alpha"),
      makeTrack("t_like", "UC_B", "Beta"),
    ];
    const recentHistory = [
      makeTrack("t_hist", "UC_C", "Gamma"),
      makeTrack("t_both", "UC_A", "Alpha"),
    ];
    const profile = buildTasteProfile({
      followedArtists,
      likedTracks,
      recentHistory,
    });
    expect(profile.hasTaste).toBe(true);
    expect(profile.artistIds).toEqual(["UC_A"]);
    expect(profile.seedTracks.map((s) => [s.videoId, s.weight])).toEqual([
      ["t_both", 6],
      ["t_like", 3],
      ["t_hist", 1],
    ]);
  });
  it("caps per-artist repeats while excluding known ids and duplicates", () => {
    const candidates = [
      makeTrack("a1", "UC_A", "Alpha"),
      makeTrack("a2", "UC_A", "Alpha"),
      makeTrack("a3", "UC_A", "Alpha"),
      makeTrack("a3", "UC_A", "Alpha"),
      makeTrack("b1", "UC_B", "Beta"),
      makeTrack("b2", "UC_B", "Beta"),
      makeTrack("b3", "UC_B", "Beta"),
      makeTrack("c1", "UC_C", "Gamma"),
      makeTrack("known", "UC_D", "Delta"),
    ];
    const picked = diversifySurpriseQueue(candidates, new Set(["known"]), {
      limit: 16,
      maxPerArtist: 2,
      rng: () => 0,
    });
    expect(picked.some((t) => t.videoId === "known")).toBe(false);
    expect(picked.filter((t) => t.artists[0]?.id === "UC_A")).toHaveLength(2);
    expect(picked.filter((t) => t.artists[0]?.id === "UC_B")).toHaveLength(2);
    expect(picked.filter((t) => t.artists[0]?.id === "UC_C")).toHaveLength(1);
    expect(picked).toHaveLength(5);
  });
  it("respects limit and handles empty candidates", () => {
    expect(
      diversifySurpriseQueue([], new Set(), { limit: 16, maxPerArtist: 2 }),
    ).toEqual([]);
    const candidates = [
      makeTrack("a1", "UC_A", "Alpha"),
      makeTrack("b1", "UC_B", "Beta"),
      makeTrack("c1", "UC_C", "Gamma"),
    ];
    expect(
      diversifySurpriseQueue(candidates, new Set(), {
        limit: 2,
        maxPerArtist: 2,
        rng: () => 0,
      }),
    ).toHaveLength(2);
  });
});
