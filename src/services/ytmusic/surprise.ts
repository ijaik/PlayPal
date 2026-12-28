import type { QueryClient } from "@tanstack/react-query";
import { isDeviceOffline } from "@/lib/network";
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
  return diversifySurpriseQueue(
    candidates,
    excludedIds,
    SURPRISE_QUEUE_LIMIT,
    MAX_PER_ARTIST,
  );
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
    } catch {}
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
          () => [],
        );
        collectPoolTracks(pool, unheardIds, radio, excludedIds);
      }
      if (unheardIds.size >= 24) break;
    } catch {}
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
  const direct = () => pickDiverse(extractSectionTracks(sections), excludedIds);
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
      const picked = await resolveFromSections(
        queryClient,
        filtered.sections,
        excludedIds,
        Math.random() < 0.5,
      );
      if (picked.length > 0) return picked;
    } catch {}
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
  if (strategy === "explore" && explore?.sections.length)
    return resolveFromSections(
      queryClient,
      explore.sections,
      excludedIds,
      true,
    );
  return [];
}
async function resolveFromExploreFallback(
  queryClient: QueryClient,
  excludedIds: ReadonlySet<string>,
): Promise<Track[]> {
  const explore = await queryClient
    .query({ ...exploreQueryOptions(), staleTime: "static" })
    .catch(() => null);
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
    } catch {}
  }
  return [];
}
let inflightSurprise: Promise<Track[]> | null = null;
export function discoverSurpriseQueue(params: {
  queryClient: QueryClient;
  homeFilters: readonly string[];
  homeSections: readonly HomeSection[];
  queue: readonly Track[];
  currentTrackId?: string | null;
}): Promise<Track[]> {
  if (inflightSurprise) return inflightSurprise;
  const pending = runDiscoverSurpriseQueue(params).finally(() => {
    if (inflightSurprise === pending) inflightSurprise = null;
  });
  inflightSurprise = pending;
  return pending;
}
async function runDiscoverSurpriseQueue(params: {
  queryClient: QueryClient;
  homeFilters: readonly string[];
  homeSections: readonly HomeSection[];
  queue: readonly Track[];
  currentTrackId?: string | null;
}): Promise<Track[]> {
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
