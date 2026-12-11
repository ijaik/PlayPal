import { Appearance } from 'react-native';
import { Uniwind } from 'uniwind';
import { create } from 'zustand';
import {
  addTrackToLocalPlaylist,
  createLocalPlaylist,
  deleteLocalPlaylist,
  getDownloadedTracks,
  getLikedTrackIds,
  getLikedTracks,
  getLocalPlaylists,
  getRecentHistory,
  recordPlayHistory,
  removeTrackFromLocalPlaylist,
  toggleTrackLike,
} from '@/services/storage/database';
import { downloadTrackOffline, removeOfflineDownload } from '@/services/storage/downloads';
import { settingsStorage } from '@/services/storage/settings';
import type {
  DownloadRecord,
  LocalPlaylist,
  StreamQualityPreference,
  ThemePreference,
  Track,
} from '@/types/music';
type LibraryState = {
  hydrated: boolean;
  theme: ThemePreference;
  quality: StreamQualityPreference;
  autoRadio: boolean;
  dynamicGlow: boolean;
  likedIds: Set<string>;
  likedTracks: Track[];
  localPlaylists: LocalPlaylist[];
  recentHistory: Track[];
  downloadedTracks: (Track & { download: DownloadRecord })[];
  downloadProgress: Record<string, number>;
  downloadError: string | null;
  recentSearches: string[];
  hydrate: () => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setQuality: (quality: StreamQualityPreference) => void;
  setAutoRadio: (enabled: boolean) => void;
  setDynamicGlow: (enabled: boolean) => void;
  toggleLike: (track: Track) => Promise<boolean>;
  isLiked: (videoId: string) => boolean;
  logHistory: (track: Track) => Promise<void>;
  refreshCollections: () => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<number>;
  deletePlaylist: (playlistId: number) => Promise<void>;
  addToPlaylist: (playlistId: number, track: Track) => Promise<void>;
  removeFromPlaylist: (playlistId: number, videoId: string) => Promise<void>;
  startDownload: (track: Track) => Promise<boolean>;
  deleteDownload: (videoId: string, localUri?: string) => Promise<void>;
  clearDownloadError: () => void;
  addSearchQuery: (query: string) => void;
  removeSearchQuery: (query: string) => void;
  clearSearchHistory: () => void;
};
let systemThemeSyncTimer: ReturnType<typeof setTimeout> | null = null;
function applyUniwindTheme(theme: ThemePreference): void {
  if (systemThemeSyncTimer) {
    clearTimeout(systemThemeSyncTimer);
    systemThemeSyncTimer = null;
  }
  try {
    if (theme === 'system') {
      Appearance.setColorScheme('auto' as Parameters<typeof Appearance.setColorScheme>[0]);
      Uniwind.setTheme('system');
      systemThemeSyncTimer = setTimeout(() => {
        systemThemeSyncTimer = null;
        if (settingsStorage.getTheme() === 'system') {
          Uniwind.setTheme('system');
        }
      }, 120);
    } else {
      Uniwind.setTheme(theme);
    }
  } catch {
  }
}
async function fetchCollectionsSnapshot() {
  const [likedIds, likedTracks, localPlaylists, recentHistory, downloadedTracks] =
    await Promise.all([
      getLikedTrackIds(),
      getLikedTracks(),
      getLocalPlaylists(),
      getRecentHistory(25),
      getDownloadedTracks(),
    ]);
  return { likedIds, likedTracks, localPlaylists, recentHistory, downloadedTracks };
}
export const useLibraryStore = create<LibraryState>((set, get) => ({
  hydrated: false,
  theme: 'dark',
  quality: 'high',
  autoRadio: true,
  dynamicGlow: true,
  likedIds: new Set<string>(),
  likedTracks: [],
  localPlaylists: [],
  recentHistory: [],
  downloadedTracks: [],
  downloadProgress: {},
  downloadError: null,
  recentSearches: [],
  hydrate: async () => {
    const theme = settingsStorage.getTheme();
    const quality = settingsStorage.getQuality();
    const autoRadio = settingsStorage.getAutoRadio();
    const dynamicGlow = settingsStorage.getDynamicGlow();
    const recentSearches = settingsStorage.getRecentSearches();
    applyUniwindTheme(theme);
    set({ theme, quality, autoRadio, dynamicGlow, recentSearches });
    try {
      const snapshot = await fetchCollectionsSnapshot();
      set({ hydrated: true, ...snapshot });
    } catch {
      set({ hydrated: true });
    }
  },
  refreshCollections: async () => {
    const snapshot = await fetchCollectionsSnapshot();
    set(snapshot);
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
  setDynamicGlow: (enabled) => {
    settingsStorage.setDynamicGlow(enabled);
    set({ dynamicGlow: enabled });
  },
  toggleLike: async (track) => {
    const liked = await toggleTrackLike(track);
    const [likedIds, likedTracks] = await Promise.all([getLikedTrackIds(), getLikedTracks()]);
    set({ likedIds, likedTracks });
    return liked;
  },
  isLiked: (videoId) => get().likedIds.has(videoId),
  logHistory: async (track) => {
    try {
      await recordPlayHistory(track);
      const recentHistory = await getRecentHistory(25);
      set({ recentHistory });
    } catch {
    }
  },
  createPlaylist: async (name, description) => {
    const id = await createLocalPlaylist(name, description);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
    return id;
  },
  deletePlaylist: async (playlistId) => {
    await deleteLocalPlaylist(playlistId);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
  },
  addToPlaylist: async (playlistId, track) => {
    await addTrackToLocalPlaylist(playlistId, track);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
  },
  removeFromPlaylist: async (playlistId, videoId) => {
    await removeTrackFromLocalPlaylist(playlistId, videoId);
    const localPlaylists = await getLocalPlaylists();
    set({ localPlaylists });
  },
  startDownload: async (track) => {
    if (track.videoId in get().downloadProgress) {
      return false;
    }
    const quality = get().quality;
    set((s) => ({
      downloadProgress: { ...s.downloadProgress, [track.videoId]: 0.02 },
      downloadError: null,
    }));
    try {
      await downloadTrackOffline(track, quality, (progress) => {
        set((s) => ({
          downloadProgress: { ...s.downloadProgress, [track.videoId]: progress },
        }));
      });
      const downloadedTracks = await getDownloadedTracks();
      set((s) => {
        const nextProgress = { ...s.downloadProgress };
        delete nextProgress[track.videoId];
        return { downloadedTracks, downloadProgress: nextProgress };
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to download track';
      set((s) => {
        const nextProgress = { ...s.downloadProgress };
        delete nextProgress[track.videoId];
        return {
          downloadProgress: nextProgress,
          downloadError: `${track.title}: ${message}`,
        };
      });
      return false;
    }
  },
  clearDownloadError: () => set({ downloadError: null }),
  deleteDownload: async (videoId, localUri) => {
    await removeOfflineDownload(videoId, localUri);
    const downloadedTracks = await getDownloadedTracks();
    set({ downloadedTracks });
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
