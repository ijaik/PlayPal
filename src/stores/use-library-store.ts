import { Uniwind } from "uniwind";
import { create } from "zustand";
import { warnDev } from "@/lib/dev-warn";
import { formatTrackCount } from "@/lib/format";
import { libraryKeys, queryClient } from "@/lib/query-client";
import { playbackController } from "@/services/audio/playback-controller";
import {
  enforceCacheLimit,
  removeCachedEntry,
} from "@/services/storage/audio-cache";
import {
  addTrackToLocalPlaylist,
  createLocalPlaylist,
  deleteLocalPlaylist,
  getDownloadedIds,
  getFollowedArtists,
  getLikedIds,
  getLocalPlaylists,
  getRecentDownloads,
  getRecentHistory,
  getSavedCollections,
  recordPlayHistory,
  removeTrackFromLocalPlaylist,
  renameLocalPlaylist,
  toggleFollowedArtist,
  toggleSavedCollection,
  toggleTrackLike,
} from "@/services/storage/database";
import {
  cancelCacheJobs,
  clearAllCaches,
  downloadTrackOffline,
  removeAllOfflineDownloads,
  removeOfflineDownload,
  sweepIncompleteFiles,
} from "@/services/storage/downloads";
import {
  DEFAULT_CACHE_LIMIT_BYTES,
  settingsStorage,
} from "@/services/storage/settings";
import { stripPlaylistPrefix } from "@/services/ytmusic/mappers";
import { ytmusicKeys } from "@/services/ytmusic/queries";
import { useUiStore } from "@/stores/use-ui-store";
import type {
  DownloadRecord,
  FollowedArtist,
  LocalPlaylist,
  SavedCollection,
  StreamQualityPreference,
  ThemePreference,
  Track,
} from "@/types/music";
type DownloadResult = { ok: boolean; skipped?: boolean; error?: string };
export type BulkDownloadProgress = { done: number; total: number };
export const savedCollectionKey = (
  kind: "album" | "playlist",
  id: string,
): string => `${kind}:${id}`;
let mutationEpoch = 0;
let likedEpoch = 0;
let playlistsEpoch = 0;
let downloadsEpoch = 0;
let savedEpoch = 0;
let followedEpoch = 0;
type LibraryState = {
  hydrated: boolean;
  theme: ThemePreference;
  quality: StreamQualityPreference;
  autoRadio: boolean;
  cacheSongs: boolean;
  cacheLimitBytes: number;
  likedIds: Set<string>;
  likedCount: number;
  downloadedIds: Set<string>;
  downloadedCount: number;
  localPlaylists: LocalPlaylist[];
  recentHistory: Track[];
  recentDownloads: (Track & { download: DownloadRecord })[];
  savedCollections: SavedCollection[];
  savedCollectionKeys: Set<string>;
  followedArtists: FollowedArtist[];
  followedArtistIds: Set<string>;
  downloadingIds: Set<string>;
  bulkDownload: BulkDownloadProgress | null;
  recentSearches: string[];
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setQuality: (quality: StreamQualityPreference) => void;
  setAutoRadio: (enabled: boolean) => void;
  setCacheSongs: (enabled: boolean) => void;
  setCacheLimitBytes: (bytes: number) => void;
  toggleLike: (track: Track) => Promise<boolean>;
  isLiked: (videoId: string) => boolean;
  logHistory: (track: Track) => Promise<void>;
  createPlaylist: (name: string) => Promise<number>;
  deletePlaylist: (playlistId: number) => Promise<void>;
  renamePlaylist: (playlistId: number, name: string) => Promise<void>;
  addToPlaylist: (playlistId: number, track: Track) => Promise<void>;
  removeFromPlaylist: (playlistId: number, videoId: string) => Promise<void>;
  toggleSaveCollection: (
    item: Omit<SavedCollection, "savedAt">,
  ) => Promise<boolean>;
  toggleFollowArtist: (
    artist: Omit<FollowedArtist, "followedAt">,
  ) => Promise<boolean>;
  startDownload: (track: Track) => Promise<DownloadResult>;
  startBulkDownload: (tracks: readonly Track[]) => Promise<{
    failed: number;
    total: number;
  }>;
  deleteDownload: (videoId: string, localUri?: string) => Promise<void>;
  clearDownloads: () => Promise<void>;
  removeCachedTrack: (videoId: string) => Promise<void>;
  clearCache: () => Promise<void>;
  addSearchQuery: (query: string) => void;
  removeSearchQuery: (query: string) => void;
  clearSearchHistory: () => void;
};
function applyUniwindTheme(theme: ThemePreference): void {
  try {
    Uniwind.setTheme(theme);
  } catch (err) {
    warnDev("applyUniwindTheme", err);
  }
}
async function fetchDownloadsSnapshot() {
  const [downloadedIds, recentDownloads] = await Promise.all([
    getDownloadedIds(),
    getRecentDownloads(10),
  ]);
  return {
    downloadedIds,
    downloadedCount: downloadedIds.size,
    recentDownloads,
  };
}
async function fetchCollectionsSnapshot() {
  const [
    likedIds,
    downloads,
    localPlaylists,
    recentHistory,
    savedCollections,
    followedArtists,
  ] = await Promise.all([
    getLikedIds(),
    fetchDownloadsSnapshot(),
    getLocalPlaylists(),
    getRecentHistory(25),
    getSavedCollections(),
    getFollowedArtists(),
  ]);
  return {
    likedIds,
    likedCount: likedIds.size,
    ...downloads,
    localPlaylists,
    recentHistory,
    savedCollections,
    savedCollectionKeys: new Set(
      savedCollections.map((c) => savedCollectionKey(c.kind, c.id)),
    ),
    followedArtists,
    followedArtistIds: new Set(followedArtists.map((a) => a.artistId)),
  };
}
export const useLibraryStore = create<LibraryState>((set, get) => {
  async function runPlaylistMutation(
    mutate: () => Promise<unknown>,
    invalidatePlaylistId?: number,
  ): Promise<void> {
    mutationEpoch++;
    const epoch = ++playlistsEpoch;
    await mutate();
    const localPlaylists = await getLocalPlaylists();
    if (epoch === playlistsEpoch) set({ localPlaylists });
    if (invalidatePlaylistId !== undefined)
      void queryClient.invalidateQueries({
        queryKey: ytmusicKeys.localPlaylist(invalidatePlaylistId),
      });
  }
  return {
    hydrated: false,
    theme: "system",
    quality: "high",
    autoRadio: true,
    cacheSongs: true,
    cacheLimitBytes: DEFAULT_CACHE_LIMIT_BYTES,
    likedIds: new Set<string>(),
    likedCount: 0,
    downloadedIds: new Set<string>(),
    downloadedCount: 0,
    localPlaylists: [],
    recentHistory: [],
    recentDownloads: [],
    savedCollections: [],
    savedCollectionKeys: new Set<string>(),
    followedArtists: [],
    followedArtistIds: new Set<string>(),
    downloadingIds: new Set<string>(),
    bulkDownload: null,
    recentSearches: [],
    hydrate: async () => {
      const theme = settingsStorage.getTheme();
      const quality = settingsStorage.getQuality();
      const autoRadio = settingsStorage.getAutoRadio();
      const cacheSongs = settingsStorage.getCacheSongs();
      const cacheLimitBytes = settingsStorage.getCacheLimitBytes();
      const recentSearches = settingsStorage.getRecentSearches();
      applyUniwindTheme(theme);
      set({
        theme,
        quality,
        autoRadio,
        cacheSongs,
        cacheLimitBytes,
        recentSearches,
      });
      const startEpoch = mutationEpoch;
      try {
        const snapshot = await fetchCollectionsSnapshot();
        if (startEpoch === mutationEpoch) set({ ...snapshot, hydrated: true });
        else set({ hydrated: true });
      } catch (err) {
        warnDev("libraryStore.hydrate", err);
        set({ hydrated: true });
      }
      setTimeout(() => {
        const sweepEpoch = downloadsEpoch;
        void (async () => {
          try {
            const didMutate = await sweepIncompleteFiles();
            if (!didMutate) return;
            void queryClient.invalidateQueries({
              queryKey: libraryKeys.cached,
            });
            if (sweepEpoch !== downloadsEpoch) return;
            const downloads = await fetchDownloadsSnapshot();
            if (sweepEpoch === downloadsEpoch) set(downloads);
            void queryClient.invalidateQueries({
              queryKey: libraryKeys.downloads,
            });
          } catch (err) {
            warnDev("libraryStore.sweepIncompleteFiles", err);
          }
        })();
      }, 1500);
    },
    setTheme: (theme) => {
      settingsStorage.setTheme(theme);
      applyUniwindTheme(theme);
      set({ theme });
    },
    setQuality: (quality) => {
      settingsStorage.setQuality(quality);
      set({ quality });
    },
    setAutoRadio: (enabled) => {
      settingsStorage.setAutoRadio(enabled);
      set({ autoRadio: enabled });
    },
    setCacheSongs: (enabled) => {
      settingsStorage.setCacheSongs(enabled);
      if (!enabled) cancelCacheJobs();
      set({ cacheSongs: enabled });
    },
    setCacheLimitBytes: (bytes) => {
      settingsStorage.setCacheLimitBytes(bytes);
      const normalized = settingsStorage.getCacheLimitBytes();
      set({ cacheLimitBytes: normalized });
      if (normalized > 0)
        void enforceCacheLimit()
          .then(() =>
            queryClient.invalidateQueries({ queryKey: libraryKeys.cached }),
          )
          .catch((err) => warnDev("enforceCacheLimit", err));
    },
    toggleLike: async (track) => {
      mutationEpoch++;
      const epoch = ++likedEpoch;
      const liked = await toggleTrackLike(track);
      playbackController.updateTrackLiked(track.videoId, liked);
      const likedIds = await getLikedIds();
      if (epoch === likedEpoch) set({ likedIds, likedCount: likedIds.size });
      void queryClient.invalidateQueries({ queryKey: libraryKeys.liked });
      return liked;
    },
    isLiked: (videoId) => get().likedIds.has(videoId),
    logHistory: async (track) => {
      try {
        mutationEpoch++;
        await recordPlayHistory(track);
        set((s) => ({
          recentHistory: [
            track,
            ...s.recentHistory.filter((t) => t.videoId !== track.videoId),
          ].slice(0, 25),
        }));
        void queryClient.invalidateQueries({ queryKey: libraryKeys.history });
      } catch (err) {
        warnDev("libraryStore.logHistory", err);
      }
    },
    createPlaylist: async (name) => {
      mutationEpoch++;
      const epoch = ++playlistsEpoch;
      const id = await createLocalPlaylist(name);
      const localPlaylists = await getLocalPlaylists();
      if (epoch === playlistsEpoch) set({ localPlaylists });
      return id;
    },
    deletePlaylist: async (playlistId) => {
      await runPlaylistMutation(
        () => deleteLocalPlaylist(playlistId),
        playlistId,
      );
    },
    renamePlaylist: async (playlistId, name) => {
      await runPlaylistMutation(() => renameLocalPlaylist(playlistId, name));
    },
    addToPlaylist: async (playlistId, track) => {
      await runPlaylistMutation(
        () => addTrackToLocalPlaylist(playlistId, track),
        playlistId,
      );
    },
    removeFromPlaylist: async (playlistId, videoId) => {
      await runPlaylistMutation(
        () => removeTrackFromLocalPlaylist(playlistId, videoId),
        playlistId,
      );
    },
    toggleSaveCollection: async (item) => {
      mutationEpoch++;
      const epoch = ++savedEpoch;
      const id =
        item.kind === "playlist" ? stripPlaylistPrefix(item.id) : item.id;
      const saved = await toggleSavedCollection({ ...item, id });
      const savedCollections = await getSavedCollections();
      if (epoch === savedEpoch)
        set({
          savedCollections,
          savedCollectionKeys: new Set(
            savedCollections.map((c) => savedCollectionKey(c.kind, c.id)),
          ),
        });
      return saved;
    },
    toggleFollowArtist: async (artist) => {
      mutationEpoch++;
      const epoch = ++followedEpoch;
      const followed = await toggleFollowedArtist(artist);
      const followedArtists = await getFollowedArtists();
      if (epoch === followedEpoch)
        set({
          followedArtists,
          followedArtistIds: new Set(followedArtists.map((a) => a.artistId)),
        });
      return followed;
    },
    startDownload: async (track) => {
      if (get().downloadingIds.has(track.videoId))
        return { ok: true, skipped: true };
      mutationEpoch++;
      const quality = get().quality;
      set((s) => {
        const next = new Set(s.downloadingIds);
        next.add(track.videoId);
        return { downloadingIds: next };
      });
      try {
        await downloadTrackOffline(track, quality);
        const epoch = ++downloadsEpoch;
        const downloads = await fetchDownloadsSnapshot();
        mutationEpoch++;
        set((s) => {
          const next = new Set(s.downloadingIds);
          next.delete(track.videoId);
          if (epoch !== downloadsEpoch) return { downloadingIds: next };
          return { ...downloads, downloadingIds: next };
        });
        void queryClient.invalidateQueries({ queryKey: libraryKeys.downloads });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unable to download track";
        set((s) => {
          const next = new Set(s.downloadingIds);
          next.delete(track.videoId);
          return { downloadingIds: next };
        });
        if (err instanceof Error && err.name === "AbortError")
          return { ok: true, skipped: true };
        return { ok: false, error: `${track.title}: ${message}` };
      }
    },
    startBulkDownload: async (tracks) => {
      if (get().bulkDownload !== null || tracks.length === 0)
        return { failed: 0, total: 0 };
      const total = tracks.length;
      let failed = 0;
      let succeeded = 0;
      set({ bulkDownload: { done: 0, total } });
      for (let i = 0; i < total; i++) {
        try {
          const result = await get().startDownload(tracks[i]);
          if (!result.ok) failed += 1;
          else if (!result.skipped) succeeded += 1;
        } catch (err) {
          warnDev("libraryStore.startBulkDownload", err);
          failed += 1;
        }
        set({ bulkDownload: { done: i + 1, total } });
      }
      set({ bulkDownload: null });
      const { showToast } = useUiStore.getState();
      if (failed > 0)
        showToast({
          message: `${failed} of ${total} songs could not be downloaded.`,
          tone: "warning",
        });
      else if (succeeded > 0)
        showToast({
          message: `Downloaded ${formatTrackCount(succeeded)}`,
          tone: "success",
        });
      return { failed, total };
    },
    deleteDownload: async (videoId, localUri) => {
      mutationEpoch++;
      const epoch = ++downloadsEpoch;
      await removeOfflineDownload(videoId, localUri);
      const downloads = await fetchDownloadsSnapshot();
      if (epoch === downloadsEpoch) set(downloads);
      void queryClient.invalidateQueries({ queryKey: libraryKeys.downloads });
    },
    clearDownloads: async () => {
      mutationEpoch++;
      const epoch = ++downloadsEpoch;
      await removeAllOfflineDownloads();
      const downloads = await fetchDownloadsSnapshot();
      if (epoch === downloadsEpoch) set(downloads);
      void queryClient.invalidateQueries({ queryKey: libraryKeys.downloads });
    },
    removeCachedTrack: async (videoId) => {
      await removeCachedEntry(videoId);
      void queryClient.invalidateQueries({ queryKey: libraryKeys.cached });
    },
    clearCache: async () => {
      await clearAllCaches();
      void queryClient.invalidateQueries({ queryKey: libraryKeys.cached });
    },
    addSearchQuery: (query) => {
      const updated = settingsStorage.addRecentSearch(query);
      set({ recentSearches: updated });
    },
    removeSearchQuery: (query) => {
      const updated = settingsStorage.removeRecentSearch(query);
      set({ recentSearches: updated });
    },
    clearSearchHistory: () => {
      settingsStorage.clearRecentSearches();
      set({ recentSearches: [] });
    },
  };
});
