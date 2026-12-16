import type { HomeSection, Track } from "@/types/music";
export const DEFAULT_SURPRISE_QUEUE_LIMIT = 16;
export function buildExcludedTrackIds(params: {
  downloadedTracks: readonly Track[];
  recentHistory: readonly Track[];
  likedTracks: readonly Track[];
  queue: readonly Track[];
  currentTrackId?: string | null;
  extraExcludedIds?: readonly string[];
}): Set<string> {
  const excluded = new Set<string>(params.extraExcludedIds);
  for (const list of [
    params.downloadedTracks,
    params.recentHistory,
    params.likedTracks,
    params.queue,
  ]) {
    for (const track of list) {
      excluded.add(track.videoId);
    }
  }
  if (params.currentTrackId) {
    excluded.add(params.currentTrackId);
  }
  return excluded;
}
export function filterUnheardTracks(
  tracks: readonly Track[],
  excludedIds: ReadonlySet<string>,
): Track[] {
  const seen = new Set<string>();
  const unheard: Track[] = [];
  for (const track of tracks) {
    if (!excludedIds.has(track.videoId) && !seen.has(track.videoId)) {
      seen.add(track.videoId);
      unheard.push(track);
    }
  }
  return unheard;
}
export function shuffledCopy<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function pickShuffledSurpriseQueue(
  candidates: readonly Track[],
  excludedIds: ReadonlySet<string>,
  limit = DEFAULT_SURPRISE_QUEUE_LIMIT,
  rng: () => number = Math.random,
): Track[] {
  const unheard = filterUnheardTracks(candidates, excludedIds);
  if (unheard.length === 0) return [];
  return shuffledCopy(unheard, rng).slice(0, limit);
}
export function extractSectionTracks(sections: readonly HomeSection[]): Track[] {
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const section of sections) {
    for (const item of section.items) {
      if (item.track && !seen.has(item.track.videoId)) {
        seen.add(item.track.videoId);
        tracks.push(item.track);
      }
    }
  }
  return tracks;
}
export function extractPlaylistIds(sections: readonly HomeSection[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const section of sections) {
    for (const item of section.items) {
      if (item.kind !== "playlist" || !item.playlistId) continue;
      const cleanId = item.playlistId.startsWith("VL")
        ? item.playlistId.slice(2)
        : item.playlistId;
      if (cleanId && !seen.has(cleanId)) {
        seen.add(cleanId);
        ids.push(cleanId);
      }
    }
  }
  return ids;
}
