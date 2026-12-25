import { Uniwind } from "uniwind";
import { create } from "zustand";
import { formatTrackCount } from "@/lib/format";
import { libraryKeys, queryClient } from "@/lib/query-client";
import { playbackController } from "@/services/audio/playback-controller";
import { removeCachedEntry } from "@/services/storage/audio-cache";
import {
  addTrackToLocalPlaylist,
  createLocalPlaylist,
  deleteLocalPlaylist,
  getDownloadedTracks,
  getLikedTracks,
  getLocalPlaylists,
  getRecentHistory,
  recordPlayHistory,
  removeTrackFromLocalPlaylist,
  renameLocalPlaylist,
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
import { settingsStorage } from "@/services/storage/settings";
import { ytmusicKeys } from "@/services/ytmusic/queries";
import { useUiStore } from "@/stores/use-ui-store";
import type {
  DownloadRecord,
  LocalPlaylist,
  StreamQualityPreference,
  ThemePreference,
  Track,
} from "@/types/music";
type DownloadResult = { ok: boolean; skipped?: boolean; error?: string };
export type BulkDownloadProgress = { done: number; total: number };
let mutationEpoch = 0;
let likedEpoch = 0;
let playlistsEpoch = 0;
let downloadsEpoch = 0;
type LibraryState = {
  hydrated: boolean;
  theme: ThemePreference;
  quality: StreamQualityPreference;
  autoRadio: boolean;
  cacheSongs: boolean;
  likedIds: Set<string>;
  downloadedIds: Set<string>;
  likedTracks: Track[];
  localPlaylists: LocalPlaylist[];
  recentHistory: Track[];
  downloadedTracks: (Track & { download: DownloadRecord })[];
  downloadProgress: Record<string, number>;
  bulkDownload: BulkDownloadProgress | null;
  recentSearches: string[];
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setQuality: (quality: StreamQualityPreference) => void;
  setAutoRadio: (enabled: boolean) => void;
  setCacheSongs: (enabled: boolean) => void;
  toggleLike: (track: Track) => Promise<boolean>;
  isLiked: (videoId: string) => boolean;
  logHistory: (track: Track) => Promise<void>;
  createPlaylist: (name: string) => Promise<number>;
  deletePlaylist: (playlistId: number) => Promise<void>;
  renamePlaylist: (playlistId: number, name: string) => Promise<void>;
  addToPlaylist: (playlistId: number, track: Track) => Promise<void>;
  removeFromPlaylist: (playlistId: number, videoId: string) => Promise<void>;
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
  } catch {}
}
async function fetchCollectionsSnapshot() {
  const [likedTracks, localPlaylists, recentHistory, downloadedTracks] =
    await Promise.all([
      getLikedTracks(),
      getLocalPlaylists(),
      getRecentHistory(25),
      getDownloadedTracks(),
    ]);
  return {
    likedIds: new Set(likedTracks.map((t) => t.videoId)),
    downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
    likedTracks,
    localPlaylists,
    recentHistory,
    downloadedTracks,
  };
}
export const useLibraryStore = create<LibraryState>((set, get) => ({
  hydrated: false,
  theme: "system",
  quality: "high",
  autoRadio: true,
  cacheSongs: true,
  likedIds: new Set<string>(),
  downloadedIds: new Set<string>(),
  likedTracks: [],
  localPlaylists: [],
  recentHistory: [],
  downloadedTracks: [],
  downloadProgress: {},
  bulkDownload: null,
  recentSearches: [],
  hydrate: async () => {
    const theme = settingsStorage.getTheme();
    const quality = settingsStorage.getQuality();
    const autoRadio = settingsStorage.getAutoRadio();
    const cacheSongs = settingsStorage.getCacheSongs();
    const recentSearches = settingsStorage.getRecentSearches();
    applyUniwindTheme(theme);
    set({
      theme,
      quality,
      autoRadio,
      cacheSongs,
      recentSearches,
    });
    try {
      await sweepIncompleteFiles();
    } catch {}
    const startEpoch = mutationEpoch;
    try {
      const snapshot = await fetchCollectionsSnapshot();
      if (startEpoch === mutationEpoch) set({ ...snapshot, hydrated: true });
      else set({ hydrated: true });
    } catch {
      set({ hydrated: true });
    }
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
  toggleLike: async (track) => {
    mutationEpoch++;
    const epoch = ++likedEpoch;
    const liked = await toggleTrackLike(track);
    playbackController.updateTrackLiked(track.videoId, liked);
    const likedTracks = await getLikedTracks();
    if (epoch === likedEpoch)
      set({
        likedIds: new Set(likedTracks.map((t) => t.videoId)),
        likedTracks,
      });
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
    } catch {}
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
    mutationEpoch++;
    const epoch = ++playlistsEpoch;
    await deleteLocalPlaylist(playlistId);
    const localPlaylists = await getLocalPlaylists();
    if (epoch === playlistsEpoch) set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  renamePlaylist: async (playlistId, name) => {
    mutationEpoch++;
    const epoch = ++playlistsEpoch;
    await renameLocalPlaylist(playlistId, name);
    const localPlaylists = await getLocalPlaylists();
    if (epoch === playlistsEpoch) set({ localPlaylists });
  },
  addToPlaylist: async (playlistId, track) => {
    mutationEpoch++;
    const epoch = ++playlistsEpoch;
    await addTrackToLocalPlaylist(playlistId, track);
    const localPlaylists = await getLocalPlaylists();
    if (epoch === playlistsEpoch) set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  removeFromPlaylist: async (playlistId, videoId) => {
    mutationEpoch++;
    const epoch = ++playlistsEpoch;
    await removeTrackFromLocalPlaylist(playlistId, videoId);
    const localPlaylists = await getLocalPlaylists();
    if (epoch === playlistsEpoch) set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  startDownload: async (track) => {
    if (track.videoId in get().downloadProgress)
      return { ok: true, skipped: true };
    mutationEpoch++;
    const quality = get().quality;
    set((s) => ({
      downloadProgress: { ...s.downloadProgress, [track.videoId]: 0.02 },
    }));
    try {
      await downloadTrackOffline(track, quality, (progress) => {
        set((s) => ({
          downloadProgress: {
            ...s.downloadProgress,
            [track.videoId]: progress,
          },
        }));
      });
      const epoch = ++downloadsEpoch;
      const downloadedTracks = await getDownloadedTracks();
      mutationEpoch++;
      set((s) => {
        const nextProgress = { ...s.downloadProgress };
        delete nextProgress[track.videoId];
        if (epoch !== downloadsEpoch) return { downloadProgress: nextProgress };
        return {
          downloadedTracks,
          downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
          downloadProgress: nextProgress,
        };
      });
      return { ok: true };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to download track";
      set((s) => {
        const nextProgress = { ...s.downloadProgress };
        delete nextProgress[track.videoId];
        return { downloadProgress: nextProgress };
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
      } catch {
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
    const downloadedTracks = await getDownloadedTracks();
    if (epoch === downloadsEpoch)
      set({
        downloadedTracks,
        downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
      });
  },
  clearDownloads: async () => {
    mutationEpoch++;
    const epoch = ++downloadsEpoch;
    await removeAllOfflineDownloads();
    const downloadedTracks = await getDownloadedTracks();
    if (epoch === downloadsEpoch)
      set({
        downloadedTracks,
        downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
      });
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
}));
