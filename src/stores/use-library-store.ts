import { Uniwind } from "uniwind";
import { create } from "zustand";
import { formatTrackCount } from "@/lib/format";
import { queryClient } from "@/lib/query-client";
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
type DownloadResult = { ok: boolean; error?: string };
type BulkDownloadState = { done: number; total: number };
let mutationEpoch = 0;
type LibraryState = {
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
  bulkDownload: BulkDownloadState | null;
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
      if (startEpoch === mutationEpoch) set(snapshot);
    } catch {}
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
    set({ cacheSongs: enabled });
  },
  toggleLike: async (track) => {
    mutationEpoch++;
    const liked = await toggleTrackLike(track);
    playbackController.updateTrackLiked(track.videoId, liked);
    const likedTracks = await getLikedTracks();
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
      void queryClient.invalidateQueries({ queryKey: ["library", "history"] });
    } catch {}
  },
  createPlaylist: async (name) => {
    mutationEpoch++;
    const id = await createLocalPlaylist(name);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
    return id;
  },
  deletePlaylist: async (playlistId) => {
    mutationEpoch++;
    await deleteLocalPlaylist(playlistId);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  renamePlaylist: async (playlistId, name) => {
    mutationEpoch++;
    await renameLocalPlaylist(playlistId, name);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
  },
  addToPlaylist: async (playlistId, track) => {
    mutationEpoch++;
    await addTrackToLocalPlaylist(playlistId, track);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  removeFromPlaylist: async (playlistId, videoId) => {
    mutationEpoch++;
    await removeTrackFromLocalPlaylist(playlistId, videoId);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
    void queryClient.invalidateQueries({
      queryKey: ytmusicKeys.localPlaylist(playlistId),
    });
  },
  startDownload: async (track) => {
    if (track.videoId in get().downloadProgress) return { ok: false };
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
      const downloadedTracks = await getDownloadedTracks();
      mutationEpoch++;
      set((s) => {
        const nextProgress = { ...s.downloadProgress };
        delete nextProgress[track.videoId];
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
      return { ok: false, error: `${track.title}: ${message}` };
    }
  },
  startBulkDownload: async (tracks) => {
    if (get().bulkDownload !== null || tracks.length === 0)
      return { failed: 0, total: 0 };
    const total = tracks.length;
    let failed = 0;
    set({ bulkDownload: { done: 0, total } });
    for (let i = 0; i < total; i++) {
      try {
        const result = await get().startDownload(tracks[i]);
        if (!result.ok) failed += 1;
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
    else
      showToast({
        message: `Downloaded ${formatTrackCount(total)}`,
        tone: "success",
      });
    return { failed, total };
  },
  deleteDownload: async (videoId, localUri) => {
    mutationEpoch++;
    await removeOfflineDownload(videoId, localUri);
    const downloadedTracks = await getDownloadedTracks();
    set({
      downloadedTracks,
      downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
    });
  },
  clearDownloads: async () => {
    mutationEpoch++;
    await removeAllOfflineDownloads();
    const downloadedTracks = await getDownloadedTracks();
    set({
      downloadedTracks,
      downloadedIds: new Set(downloadedTracks.map((d) => d.videoId)),
    });
  },
  removeCachedTrack: async (videoId) => {
    await removeCachedEntry(videoId);
    void queryClient.invalidateQueries({ queryKey: ["library", "cached"] });
  },
  clearCache: async () => {
    await clearAllCaches();
    void queryClient.invalidateQueries({ queryKey: ["library", "cached"] });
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
