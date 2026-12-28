import { queryOptions } from "@tanstack/react-query";
import { getLocalPlaylistTracks } from "@/services/storage/database";
import {
  fetchAlbum,
  fetchArtist,
  fetchExplore,
  fetchHomeFeed,
  fetchMoodPlaylistOrBrowse,
  fetchPlaylist,
  fetchSearchSuggestions,
  searchMusic,
} from "@/services/ytmusic/api";
import { stripPlaylistPrefix } from "@/services/ytmusic/mappers";
import type { SearchFilter } from "@/types/music";
export const ytmusicKeys = {
  all: ["ytmusic"] as const,
  home: (filter: string | null) => ["ytmusic", "home", filter ?? "all"] as const,
  explore: () => ["ytmusic", "explore"] as const,
  mood: (browseId: string, params?: string, title?: string) =>
    ["ytmusic", "mood", browseId, params ?? "", title ?? ""] as const,
  suggestions: (query: string) => ["ytmusic", "suggestions", query] as const,
  search: (query: string, filter: SearchFilter) =>
    ["ytmusic", "search", query, filter] as const,
  album: (browseId: string) => ["ytmusic", "album", browseId] as const,
  playlist: (playlistId: string) =>
    ["ytmusic", "playlist", stripPlaylistPrefix(playlistId)] as const,
  artist: (artistId: string) => ["ytmusic", "artist", artistId] as const,
  localPlaylist: (playlistId: number) =>
    ["library", "local-playlist", playlistId] as const,
};
export function homeFeedQueryOptions(filter: string | null) {
  return queryOptions({
    queryKey: ytmusicKeys.home(filter),
    queryFn: () => fetchHomeFeed(filter, false),
  });
}
export function exploreQueryOptions() {
  return queryOptions({
    queryKey: ytmusicKeys.explore(),
    queryFn: () => fetchExplore(),
  });
}
export function moodBrowseQueryOptions(
  browseId: string,
  params?: string,
  title?: string,
) {
  return queryOptions({
    queryKey: ytmusicKeys.mood(browseId, params, title),
    queryFn: () => fetchMoodPlaylistOrBrowse(browseId, params, title),
    enabled: Boolean(browseId),
  });
}
export function searchSuggestionsQueryOptions(query: string) {
  const trimmed = query.trim();
  return queryOptions({
    queryKey: ytmusicKeys.suggestions(trimmed),
    queryFn: ({ signal }) => fetchSearchSuggestions(trimmed, signal),
    enabled: trimmed.length > 0,
    staleTime: 1000 * 60 * 2,
  });
}
export function searchMusicQueryOptions(query: string, filter: SearchFilter) {
  const trimmed = query.trim();
  return queryOptions({
    queryKey: ytmusicKeys.search(trimmed, filter),
    queryFn: ({ signal }) => searchMusic(trimmed, filter, signal),
    enabled: trimmed.length > 0,
  });
}
export function albumQueryOptions(browseId: string) {
  return queryOptions({
    queryKey: ytmusicKeys.album(browseId),
    queryFn: () => fetchAlbum(browseId),
    enabled: Boolean(browseId),
  });
}
export function playlistQueryOptions(playlistId: string) {
  return queryOptions({
    queryKey: ytmusicKeys.playlist(playlistId),
    queryFn: () => fetchPlaylist(playlistId),
    enabled: Boolean(playlistId),
  });
}
export function artistQueryOptions(artistId: string) {
  return queryOptions({
    queryKey: ytmusicKeys.artist(artistId),
    queryFn: () => fetchArtist(artistId),
    enabled: Boolean(artistId),
  });
}
export function localPlaylistTracksQueryOptions(playlistId: number) {
  return queryOptions({
    queryKey: ytmusicKeys.localPlaylist(playlistId),
    queryFn: () => getLocalPlaylistTracks(playlistId),
    enabled: playlistId > 0,
    staleTime: Infinity,
    networkMode: "always",
  });
}
