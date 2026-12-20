import type { QueryClient } from "@tanstack/react-query";
import { isDeviceOffline } from "@/lib/network";
import { searchMusic } from "@/services/ytmusic/api";
import {
  exploreQueryOptions,
  homeFeedQueryOptions,
  moodBrowseQueryOptions,
  playlistQueryOptions,
} from "@/services/ytmusic/queries";
import {
  buildExcludedTrackIds,
  extractPlaylistIds,
  extractSectionTracks,
  pickShuffledSurpriseQueue,
  shuffledCopy,
} from "@/services/ytmusic/surprise-utils";
import type { ExploreData, HomeSection, Track } from "@/types/music";
const DISCOVERY_FALLBACK_QUERIES = [
  "Pop",
  "Rock",
  "Hip Hop",
  "R&B",
  "Jazz",
  "Country",
  "Classical",
  "Electronic",
  "Metal",
];
const MAX_SESSION_HISTORY = 50;
const sessionSurprisedIds: string[] = [];
function rememberSurprisedId(videoId: string): void {
  const existing = sessionSurprisedIds.indexOf(videoId);
  if (existing !== -1) {
    sessionSurprisedIds.splice(existing, 1);
  }
  sessionSurprisedIds.push(videoId);
  if (sessionSurprisedIds.length > MAX_SESSION_HISTORY) {
    sessionSurprisedIds.shift();
  }
}
async function resolveFromPlaylistIds(
  queryClient: QueryClient,
  playlistIds: readonly string[],
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  for (const playlistId of shuffledCopy(playlistIds).slice(0, 2)) {
    try {
      const playlist = await queryClient.query({
        ...playlistQueryOptions(playlistId),
        staleTime: "static",
      });
      const picked = pickShuffledSurpriseQueue(playlist.tracks, excludedIds);
      if (picked.length > 0) return picked;
    } catch {}
  }
  return [];
}
async function resolveFromSections(
  queryClient: QueryClient,
  sections: readonly HomeSection[],
  excludedIds: ReadonlySet<string>,
  preferPlaylists = false,
): Promise<Track[]> {
  const direct = () =>
    pickShuffledSurpriseQueue(extractSectionTracks(sections), excludedIds);
  const viaPlaylists = () =>
    resolveFromPlaylistIds(
      queryClient,
      extractPlaylistIds(sections),
      excludedIds,
    );
  if (preferPlaylists) {
    const fromPlaylists = await viaPlaylists();
    return fromPlaylists.length > 0 ? fromPlaylists : direct();
  }
  const directTracks = direct();
  return directTracks.length > 0 ? directTracks : viaPlaylists();
}
async function tryDiscoveryStrategy(
  strategy: "mood" | "filter" | "explore",
  queryClient: QueryClient,
  explore: ExploreData | null,
  homeFilters: readonly string[],
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  if (strategy === "mood" && explore?.moods.length) {
    const moodsWithIds = shuffledCopy(
      explore.moods.filter((m) => Boolean(m.browseId)),
    );
    for (const mood of moodsWithIds.slice(0, 2)) {
      try {
        const moodBrowse = await queryClient.query({
          ...moodBrowseQueryOptions(mood.browseId!, mood.params, mood.title),
          staleTime: "static",
        });
        const picked = await resolveFromPlaylistIds(
          queryClient,
          extractPlaylistIds(moodBrowse.sections),
          excludedIds,
        );
        if (picked.length > 0) return picked;
      } catch {}
    }
  }
  if (strategy === "filter" && homeFilters.length > 0) {
    for (const filter of shuffledCopy(homeFilters).slice(0, 2)) {
      try {
        const filtered = await queryClient.query({
          ...homeFeedQueryOptions(filter),
          staleTime: "static",
        });
        const picked = await resolveFromSections(
          queryClient,
          filtered.sections,
          excludedIds,
          Math.random() < 0.5,
        );
        if (picked.length > 0) return picked;
      } catch {}
    }
  }
  if (strategy === "explore" && explore?.sections.length) {
    return resolveFromSections(
      queryClient,
      explore.sections,
      excludedIds,
      true,
    );
  }
  return [];
}
async function findUnheardDiscoveryQueue(params: {
  queryClient: QueryClient;
  homeFilters: readonly string[];
  homeSections: readonly HomeSection[];
  excludedIds: ReadonlySet<string>;
}): Promise<Track[]> {
  const explore = await params.queryClient
    .query({ ...exploreQueryOptions(), staleTime: "static" })
    .catch(() => null);
  for (const strategy of shuffledCopy(["mood", "filter", "explore"] as const)) {
    const picked = await tryDiscoveryStrategy(
      strategy,
      params.queryClient,
      explore,
      params.homeFilters,
      params.excludedIds,
    );
    if (picked.length > 0) return picked;
  }
  const homeUnheard = pickShuffledSurpriseQueue(
    extractSectionTracks(params.homeSections),
    params.excludedIds,
  );
  if (homeUnheard.length > 0) return homeUnheard;
  for (const query of shuffledCopy(DISCOVERY_FALLBACK_QUERIES).slice(0, 2)) {
    try {
      const searched = await searchMusic(query, "songs");
      const picked = pickShuffledSurpriseQueue(
        searched.tracks,
        params.excludedIds,
      );
      if (picked.length > 0) return picked;
    } catch {}
  }
  return [];
}
export async function discoverSurpriseQueue(params: {
  queryClient: QueryClient;
  homeFilters: readonly string[];
  homeSections: readonly HomeSection[];
  downloadedTracks: readonly Track[];
  recentHistory: readonly Track[];
  likedTracks: readonly Track[];
  queue: readonly Track[];
  currentTrackId?: string | null;
}): Promise<Track[]> {
  if (await isDeviceOffline()) {
    throw new Error(
      "You are offline. Connect to the internet to discover new music.",
    );
  }
  const excludedIds = buildExcludedTrackIds({
    downloadedTracks: params.downloadedTracks,
    recentHistory: params.recentHistory,
    likedTracks: params.likedTracks,
    queue: params.queue,
    currentTrackId: params.currentTrackId,
    extraExcludedIds: sessionSurprisedIds,
  });
  const picked = await findUnheardDiscoveryQueue({
    queryClient: params.queryClient,
    homeFilters: params.homeFilters,
    homeSections: params.homeSections,
    excludedIds,
  });
  if (picked.length === 0) {
    throw new Error("Could not find a new song right now. Please try again.");
  }
  rememberSurprisedId(picked[0].videoId);
  return picked;
}
