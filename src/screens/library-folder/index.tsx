import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { ErrorRetryCard, NotFoundState } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import {
  sortTracks,
  TrackCollectionHeader,
  type TrackSortMode,
} from "@/components/ui/track-collection-header";
import { useBulkDownload } from "@/hooks/use-bulk-download";
import { confirmClearSongCache } from "@/lib/confirm-clear-cache";
import { goBackOrHome } from "@/lib/navigation";
import { libraryKeys, queryClient } from "@/lib/query-client";
import {
  formatBytes,
  getAudioCacheUsage,
} from "@/services/storage/audio-cache";
import {
  getCachedTracksCount,
  getCachedTracksPage,
  getHistoryCount,
  getHistoryPage,
} from "@/services/storage/database";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { Track } from "@/types/music";
type Collection = "liked" | "downloads" | "cached" | "history";
const PAGE_SIZE = 50;
const META: Record<Collection, { title: string; empty: string }> = {
  liked: {
    title: "Liked Songs",
    empty: "Tap the heart on any song to save it here.",
  },
  downloads: {
    title: "Downloads",
    empty: "Download songs from a song menu to play offline.",
  },
  cached: {
    title: "Cached",
    empty:
      "Songs you stream while Audio Cache is on show up here for offline playback.",
  },
  history: { title: "History", empty: "Songs you play will show up here." },
};
export default function LibraryFolderScreen() {
  const params = useLocalSearchParams<{ collection?: string }>();
  const rawCollection = params.collection;
  const isValidCollection =
    !rawCollection ||
    rawCollection === "liked" ||
    rawCollection === "downloads" ||
    rawCollection === "cached" ||
    rawCollection === "history";
  const collection: Collection =
    rawCollection === "downloads" ||
    rawCollection === "cached" ||
    rawCollection === "history"
      ? rawCollection
      : "liked";
  const meta = META[collection];
  const [sortMode, setSortMode] = useState<TrackSortMode>("recent");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const hydrated = useLibraryStore((s) => s.hydrated);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const clearDownloads = useLibraryStore((s) => s.clearDownloads);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const screenOptions = useMemo(() => ({ title: meta.title }), [meta.title]);
  const isPagedCollection = collection === "history" || collection === "cached";
  const pagedQueryKey =
    collection === "cached" ? libraryKeys.cached : libraryKeys.history;
  const localPagedQuery = useInfiniteQuery({
    queryKey: pagedQueryKey,
    enabled: isPagedCollection,
    networkMode: "always",
    staleTime: 0,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const fetchPage =
        collection === "cached" ? getCachedTracksPage : getHistoryPage;
      const fetchCount =
        collection === "cached" ? getCachedTracksCount : getHistoryCount;
      const [tracks, total] = await Promise.all([
        fetchPage(PAGE_SIZE, pageParam),
        pageParam === 0 ? fetchCount() : Promise.resolve(-1),
      ]);
      return { tracks, total, nextOffset: pageParam + tracks.length };
    },
    getNextPageParam: (lastPage, allPages) => {
      const total = allPages[0]?.total ?? 0;
      const loaded = allPages.reduce((sum, p) => sum + p.tracks.length, 0);
      if (lastPage.tracks.length < PAGE_SIZE || loaded >= total)
        return undefined;
      return lastPage.nextOffset;
    },
  });
  const { data: cachedUsage = { bytes: 0, files: 0 } } = useQuery({
    queryKey: libraryKeys.cachedUsage,
    queryFn: getAudioCacheUsage,
    enabled: collection === "cached",
    networkMode: "always",
    staleTime: 0,
  });
  const pagedTracks = useMemo(() => {
    const pages = localPagedQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const page of pages) {
      for (const track of page.tracks) {
        if (!seen.has(track.videoId)) {
          seen.add(track.videoId);
          combined.push(track);
        }
      }
    }
    return combined;
  }, [localPagedQuery.data]);
  const tracks = useMemo(() => {
    const base =
      collection === "liked"
        ? likedTracks
        : collection === "downloads"
          ? downloadedTracks
          : pagedTracks;
    return sortTracks(base, sortMode);
  }, [collection, downloadedTracks, likedTracks, pagedTracks, sortMode]);
  const pagedTotal = localPagedQuery.data?.pages[0]?.total ?? -1;
  const hasUnloaded = isPagedCollection && Boolean(localPagedQuery.hasNextPage);
  const loadAllPaged = useCallback(async (): Promise<Track[] | null> => {
    if (!isPagedCollection || !localPagedQuery.hasNextPage) return tracks;
    try {
      const fetchPage =
        collection === "cached" ? getCachedTracksPage : getHistoryPage;
      const fetchCount =
        collection === "cached" ? getCachedTracksCount : getHistoryCount;
      const total = await fetchCount();
      const rows = await fetchPage(Math.max(total, PAGE_SIZE), 0);
      queryClient.setQueryData(pagedQueryKey, {
        pages: [{ tracks: rows, total: rows.length, nextOffset: rows.length }],
        pageParams: [0],
      });
      return rows;
    } catch {
      showToast({
        message: "Unable to load all songs right now.",
        tone: "error",
      });
      return null;
    }
  }, [
    collection,
    isPagedCollection,
    localPagedQuery.hasNextPage,
    pagedQueryKey,
    showToast,
    tracks,
  ]);
  const handleSortChange = useCallback(
    (mode: TrackSortMode) => {
      setSortMode(mode);
      if (mode !== "recent" && hasUnloaded) void loadAllPaged();
    },
    [hasUnloaded, loadAllPaged],
  );
  const { bulk, missingCount, downloadDisabled, downloadAll } = useBulkDownload(
    tracks,
    hasUnloaded
      ? { loadAll: loadAllPaged, unloadedCount: Math.max(pagedTotal, 1) }
      : undefined,
  );
  const loadMorePaged = useCallback(() => {
    if (
      isPagedCollection &&
      localPagedQuery.hasNextPage &&
      !localPagedQuery.isFetchingNextPage
    )
      void localPagedQuery.fetchNextPage();
  }, [isPagedCollection, localPagedQuery]);
  const removeAllDownloads = () => {
    if (downloadedTracks.length === 0) return;
    showDialog({
      title: "Remove all downloads?",
      message: "Downloaded files will be deleted from this device.",
      cancelLabel: "Cancel",
      confirmLabel: "Remove",
      destructive: true,
      onConfirm: () => {
        void clearDownloads()
          .then(() =>
            showToast({ message: "Removed all downloads", tone: "neutral" }),
          )
          .catch(() =>
            showToast({
              message: "Unable to remove all downloads right now.",
              tone: "error",
            }),
          );
      },
    });
  };
  const confirmClearCache = () => {
    if (tracks.length === 0) return;
    confirmClearSongCache({
      clearing: clearingCache,
      setClearing: setClearingCache,
    });
  };
  const displayedCount =
    isPagedCollection && pagedTotal >= 0 ? pagedTotal : tracks.length;
  if (!isValidCollection) {
    return (
      <ScreenShell>
        <Stack.Screen options={{ title: "Collection" }} />
        <NotFoundState
          title="Collection not found"
          message="This library collection does not exist."
          onGoBack={goBackOrHome}
        />
      </ScreenShell>
    );
  }
  const metaSuffix =
    collection === "downloads"
      ? "Offline"
      : collection === "cached" && cachedUsage.bytes > 0
        ? formatBytes(cachedUsage.bytes)
        : undefined;
  const secondaryAction =
    collection === "downloads"
      ? {
          label: "Remove all",
          accessibilityLabel: "Remove all downloads",
          disabled: downloadedTracks.length === 0,
          onPress: removeAllDownloads,
        }
      : collection === "cached"
        ? {
            label: clearingCache ? "Clearing..." : "Clear cache",
            accessibilityLabel: "Clear cached songs",
            disabled: tracks.length === 0 || clearingCache,
            onPress: confirmClearCache,
          }
        : undefined;
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      <FlashList
        data={tracks}
        keyExtractor={(track) => track.videoId}
        contentContainerStyle={{ paddingBottom: 48 }}
        onEndReached={loadMorePaged}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <TrackCollectionHeader
            className="w-full max-w-5xl self-center px-4 pb-3 pt-3"
            trackCount={displayedCount}
            metaSuffix={metaSuffix}
            sortMode={sortMode}
            onSortChange={handleSortChange}
            onPlay={() => void playCollection(tracks, false)}
            onShuffle={() => void playCollection(tracks, true)}
            showDownloadAll={collection !== "downloads"}
            missingCount={missingCount}
            downloadDisabled={downloadDisabled}
            bulk={bulk}
            onDownloadAll={downloadAll}
            secondaryAction={secondaryAction}
          />
        }
        ListEmptyComponent={
          isPagedCollection && localPagedQuery.error ? (
            <ErrorRetryCard
              title="Unable to load songs"
              message={
                localPagedQuery.error.message || "Try again in a moment."
              }
              onRetry={() => void localPagedQuery.refetch()}
            />
          ) : (isPagedCollection && localPagedQuery.isPending) ||
            (!isPagedCollection && !hydrated) ? null : (
            <View className="items-center px-6 py-16">
              <Text className="text-base font-bold text-foreground">
                Nothing here yet
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                {meta.empty}
              </Text>
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <View className="w-full max-w-5xl self-center">
            <TrackRow
              track={item}
              className="mx-2"
              onPress={() => void playTrack(item, tracks, index)}
              onMorePress={setSheetTrack}
            />
          </View>
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </ScreenShell>
  );
}
