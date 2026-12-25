import type { FollowedArtist, Track } from "@/types/music";
import { filterUnheardTracks, shuffledCopy } from "./surprise-utils";
export type TasteSeed = {
  videoId: string;
  weight: number;
  artistId?: string;
  artistName?: string;
};
export type TasteProfile = {
  hasTaste: boolean;
  artistIds: string[];
  seedTracks: TasteSeed[];
};
function primaryArtistKey(track: Track): string {
  const first = track.artists[0];
  if (first?.id) return first.id;
  const name = first?.name?.trim() || track.artistNames.trim();
  return name.toLowerCase();
}
export function buildTasteProfile(params: {
  followedArtists: readonly FollowedArtist[];
  likedTracks: readonly Track[];
  recentHistory: readonly Track[];
}): TasteProfile {
  const artistIds: string[] = [];
  const followedSet = new Set<string>();
  for (const artist of params.followedArtists) {
    if (!artist.artistId || followedSet.has(artist.artistId)) continue;
    followedSet.add(artist.artistId);
    artistIds.push(artist.artistId);
  }
  const seeds = new Map<string, TasteSeed>();
  const addSeed = (track: Track, baseWeight: number) => {
    if (!track.videoId) return;
    const primary = track.artists[0];
    const isFollowed = Boolean(primary?.id && followedSet.has(primary.id));
    const existing = seeds.get(track.videoId);
    if (existing) {
      existing.weight += baseWeight;
      return;
    }
    seeds.set(track.videoId, {
      videoId: track.videoId,
      weight: baseWeight + (isFollowed ? 2 : 0),
      artistId: primary?.id,
      artistName: primary?.name || track.artistNames,
    });
  };
  for (const track of params.likedTracks) addSeed(track, 3);
  for (const track of params.recentHistory) addSeed(track, 1);
  const seedTracks = [...seeds.values()].sort((a, b) => b.weight - a.weight);
  return {
    hasTaste: artistIds.length > 0 || seedTracks.length > 0,
    artistIds,
    seedTracks,
  };
}
export function diversifySurpriseQueue(
  candidates: readonly Track[],
  excludedIds: ReadonlySet<string>,
  limit = 16,
  maxPerArtist = 2,
  rng: () => number = Math.random,
): Track[] {
  const unheard = shuffledCopy(
    filterUnheardTracks(candidates, excludedIds),
    rng,
  );
  if (unheard.length === 0 || limit <= 0 || maxPerArtist <= 0) return [];
  const counts = new Map<string, number>();
  const picked: Track[] = [];
  for (const track of unheard) {
    const key = primaryArtistKey(track) || track.videoId;
    const count = counts.get(key) ?? 0;
    if (count >= maxPerArtist) continue;
    counts.set(key, count + 1);
    picked.push(track);
    if (picked.length >= limit) break;
  }
  return picked;
}
