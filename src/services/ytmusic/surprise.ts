import type { QueryClient } from "@tanstack/react-query";
import { warnDev } from "@/lib/dev-warn";
import { isDeviceOffline, getErrorCode, isNetworkError } from "@/lib/network";
import { getKnownTrackIds, getTasteSeeds } from "@/services/storage/database";
import { fetchUpNextRadio, searchMusic } from "@/services/ytmusic/api";
import {
  artistQueryOptions,
  exploreQueryOptions,
  homeFeedQueryOptions,
  moodBrowseQueryOptions,
  playlistQueryOptions,
} from "@/services/ytmusic/queries";
import {
  extractPlaylistIds,
  extractSectionTracks,
  shuffledCopy,
} from "@/services/ytmusic/surprise-utils";
import {
  buildTasteProfile,
  diversifySurpriseQueue,
  type TasteProfile,
} from "@/services/ytmusic/taste-profile";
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
const SURPRISE_QUEUE_LIMIT = 16;
const MAX_PER_ARTIST = 2;
const sessionSurprisedIds: string[] = [];
function rememberSurprisedId(videoId: string): void {
  const existing = sessionSurprisedIds.indexOf(videoId);
  if (existing !== -1) sessionSurprisedIds.splice(existing, 1);
  sessionSurprisedIds.push(videoId);
  if (sessionSurprisedIds.length > MAX_SESSION_HISTORY)
    sessionSurprisedIds.shift();
}
function pickDiverse(
  candidates: readonly Track[],
  excludedIds: ReadonlySet<string>,
): Track[] {
  return diversifySurpriseQueue(candidates, excludedIds, {
    limit: SURPRISE_QUEUE_LIMIT,
    maxPerArtist: MAX_PER_ARTIST,
  });
}
function handleCandidateError(context: string, err: unknown): void {
  if (isNetworkError(err) || getErrorCode(err) === "ERR_RECAPTCHA_429")
    throw err;
  warnDev(context, err);
}
function collectPoolTracks(
  pool: Track[],
  unheardIds: Set<string>,
  items: readonly Track[],
  excludedIds: ReadonlySet<string>,
): void {
  for (const track of items) {
    pool.push(track);
    if (!excludedIds.has(track.videoId)) unheardIds.add(track.videoId);
  }
}
async function resolveFromTasteSeeds(
  taste: TasteProfile,
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  if (taste.seedTracks.length === 0) return [];
  const pool: Track[] = [];
  const unheardIds = new Set<string>();
  for (const seed of shuffledCopy(taste.seedTracks.slice(0, 6)).slice(0, 2)) {
    try {
      const radio = await fetchUpNextRadio(seed.videoId);
      collectPoolTracks(pool, unheardIds, radio, excludedIds);
      if (unheardIds.size >= 24) break;
    } catch (err) {
      handleCandidateError("surprise.tasteSeed", err);
    }
  }
  return pickDiverse(pool, excludedIds);
}
async function resolveFromFollowedArtists(
  queryClient: QueryClient,
  taste: TasteProfile,
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  if (taste.artistIds.length === 0) return [];
  const pool: Track[] = [];
  const unheardIds = new Set<string>();
  for (const artistId of shuffledCopy(taste.artistIds).slice(0, 2)) {
    try {
      const artist = await queryClient.query({
        ...artistQueryOptions(artistId),
        staleTime: "static",
      });
      collectPoolTracks(pool, unheardIds, artist.topTracks, excludedIds);
      if (artist.topTracks[0]) {
        const radio = await fetchUpNextRadio(artist.topTracks[0].videoId).catch(
          (err) => {
            handleCandidateError("surprise.artistRadio", err);
            return [];
          },
        );
        collectPoolTracks(pool, unheardIds, radio, excludedIds);
      }
      if (unheardIds.size >= 24) break;
    } catch (err) {
      handleCandidateError("surprise.followedArtist", err);
    }
  }
  return pickDiverse(pool, excludedIds);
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
      const picked = pickDiverse(playlist.tracks, excludedIds);
      if (picked.length > 0) return picked;
    } catch (err) {
      handleCandidateError("surprise.playlist", err);
    }
  }
  return [];
}
async function resolveTracksThenPlaylists(
  queryClient: QueryClient,
  sections: readonly HomeSection[],
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  const direct = pickDiverse(extractSectionTracks(sections), excludedIds);
  if (direct.length > 0) return direct;
  return resolveFromPlaylistIds(
    queryClient,
    extractPlaylistIds(sections),
    excludedIds,
  );
}
async function resolvePlaylistsThenTracks(
  queryClient: QueryClient,
  sections: readonly HomeSection[],
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  const fromPlaylists = await resolveFromPlaylistIds(
    queryClient,
    extractPlaylistIds(sections),
    excludedIds,
  );
  if (fromPlaylists.length > 0) return fromPlaylists;
  return pickDiverse(extractSectionTracks(sections), excludedIds);
}
async function resolveFromHome(
  queryClient: QueryClient,
  homeFilters: readonly string[],
  homeSections: readonly HomeSection[],
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  const fromCurrent = pickDiverse(
    extractSectionTracks(homeSections),
    excludedIds,
  );
  if (fromCurrent.length > 0) return fromCurrent;
  for (const filter of shuffledCopy(homeFilters).slice(0, 2)) {
    try {
      const filtered = await queryClient.query({
        ...homeFeedQueryOptions(filter),
        staleTime: "static",
      });
      const picked =
        Math.random() < 0.5
          ? await resolvePlaylistsThenTracks(
              queryClient,
              filtered.sections,
              excludedIds,
            )
          : await resolveTracksThenPlaylists(
              queryClient,
              filtered.sections,
              excludedIds,
            );
      if (picked.length > 0) return picked;
    } catch (err) {
      handleCandidateError("surprise.homeFilter", err);
    }
  }
  return [];
}
async function tryExploreStrategy(
  strategy: "mood" | "explore",
  queryClient: QueryClient,
  explore: ExploreData | null,
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  if (strategy === "mood" && explore?.moods.length) {
    const moodsWithIds = shuffledCopy(
      explore.moods.filter((mood) => Boolean(mood.browseId)),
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
      } catch (err) {
        handleCandidateError("surprise.mood", err);
      }
    }
  }
  if (strategy === "explore" && explore?.sections.length)
    return resolvePlaylistsThenTracks(
      queryClient,
      explore.sections,
      excludedIds,
    );
  return [];
}
async function resolveFromExploreFallback(
  queryClient: QueryClient,
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  const explore = await queryClient
    .query({ ...exploreQueryOptions(), staleTime: "static" })
    .catch((err) => {
      handleCandidateError("surprise.explore", err);
      return null;
    });
  for (const strategy of shuffledCopy(["mood", "explore"] as const)) {
    const picked = await tryExploreStrategy(
      strategy,
      queryClient,
      explore,
      excludedIds,
    );
    if (picked.length > 0) return picked;
  }
  for (const query of shuffledCopy(DISCOVERY_FALLBACK_QUERIES).slice(0, 2)) {
    try {
      const searched = await searchMusic(query, "songs");
      const picked = pickDiverse(searched.tracks, excludedIds);
      if (picked.length > 0) return picked;
    } catch (err) {
      handleCandidateError("surprise.fallbackSearch", err);
    }
  }
  return [];
}
type DiscoverSurpriseParams = {
  queryClient: QueryClient;
  homeFilters: readonly string[];
  homeSections: readonly HomeSection[];
  queue: readonly Track[];
  currentTrackId?: string | null;
};
let inflightSurprise: Promise<Track[]> | null = null;
export function discoverSurpriseQueue(
  params: DiscoverSurpriseParams,
): Promise<Track[]> {
  if (inflightSurprise) return inflightSurprise;
  const pending = runDiscoverSurpriseQueue(params).finally(() => {
    if (inflightSurprise === pending) inflightSurprise = null;
  });
  inflightSurprise = pending;
  return pending;
}
async function runDiscoverSurpriseQueue(
  params: DiscoverSurpriseParams,
): Promise<Track[]> {
  if (await isDeviceOffline())
    throw new Error(
      "You are offline. Connect to the internet to discover new music.",
    );
  const [knownIds, seeds] = await Promise.all([
    getKnownTrackIds(),
    getTasteSeeds(),
  ]);
  const excludedIds = new Set<string>(knownIds);
  for (const id of sessionSurprisedIds) excludedIds.add(id);
  for (const track of params.queue) excludedIds.add(track.videoId);
  if (params.currentTrackId) excludedIds.add(params.currentTrackId);
  const taste = buildTasteProfile(seeds);
  let picked: Track[] = [];
  if (taste.hasTaste) {
    picked = await resolveFromTasteSeeds(taste, excludedIds);
    if (picked.length === 0)
      picked = await resolveFromFollowedArtists(
        params.queryClient,
        taste,
        excludedIds,
      );
    if (picked.length === 0)
      picked = await resolveFromHome(
        params.queryClient,
        params.homeFilters,
        params.homeSections,
        excludedIds,
      );
  }
  if (picked.length === 0)
    picked = await resolveFromExploreFallback(params.queryClient, excludedIds);
  if (picked.length === 0 && !taste.hasTaste)
    picked = await resolveFromHome(
      params.queryClient,
      params.homeFilters,
      params.homeSections,
      excludedIds,
    );
  if (picked.length === 0)
    throw new Error("Could not find a new song right now. Please try again.");
  for (const track of picked) rememberSurprisedId(track.videoId);
  return picked;
}
