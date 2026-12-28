import { FlashList } from "@shopify/flash-list";
import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { ErrorRetryCard, NotFoundState } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import {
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
  getDownloadedCount,
  getDownloadedTracksPage,
  getHistoryCount,
  getHistoryPage,
  getLikedCount,
  getLikedTracksPage,
} from "@/services/storage/database";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { Track } from "@/types/music";
type Collection = "liked" | "downloads" | "cached" | "history";
type FolderPage = { tracks: Track[]; total: number; nextOffset: number };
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
const FETCHERS: Record<
  Collection,
  {
    page: (
      limit?: number,
      offset?: number,
      sortMode?: TrackSortMode,
    ) => Promise<Track[]>;
    count: () => Promise<number>;
  }
> = {
  liked: { page: getLikedTracksPage, count: getLikedCount },
  downloads: { page: getDownloadedTracksPage, count: getDownloadedCount },
  cached: { page: getCachedTracksPage, count: getCachedTracksCount },
  history: { page: getHistoryPage, count: getHistoryCount },
};
const FolderTrackRow = memo(function FolderTrackRow({
  track,
  index,
  onPressTrack,
  onMorePress,
}: {
  track: Track;
  index: number;
  onPressTrack: (track: Track, index: number) => void;
  onMorePress: (track: Track) => void;
}) {
  return (
    <TrackRow
      track={track}
      className="mx-2"
      onPress={() => onPressTrack(track, index)}
      onMorePress={onMorePress}
    />
  );
});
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
  const likedCount = useLibraryStore((s) => s.likedCount);
  const downloadedCount = useLibraryStore((s) => s.downloadedCount);
  const clearDownloads = useLibraryStore((s) => s.clearDownloads);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const screenOptions = useMemo(() => ({ title: meta.title }), [meta.title]);
  const baseKey =
    collection === "liked"
      ? libraryKeys.liked
      : collection === "downloads"
        ? libraryKeys.downloads
        : collection === "cached"
          ? libraryKeys.cached
          : libraryKeys.history;
  const pagedQueryKey = useMemo(
    () => [...baseKey, sortMode] as const,
    [baseKey, sortMode],
  );
  const pagedQuery = useInfiniteQuery({
    queryKey: pagedQueryKey,
    enabled: isValidCollection,
    networkMode: "always",
    staleTime: Infinity,
    initialPageParam: 0,
    placeholderData: (
      prev: InfiniteData<FolderPage, number> | undefined,
      prevQuery,
    ) => (prevQuery?.queryKey[1] === collection ? prev : undefined),
    queryFn: async ({ pageParam }) => {
      const fetcher = FETCHERS[collection];
      const [tracks, total] = await Promise.all([
        fetcher.page(PAGE_SIZE, pageParam, sortMode),
        pageParam === 0 ? fetcher.count() : Promise.resolve(-1),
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
    staleTime: Infinity,
  });
  const tracks = useMemo(() => {
    const pages = pagedQuery.data?.pages ?? [];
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
  }, [pagedQuery.data]);
  const tracksRef = useRef<Track[]>(tracks);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  const pagedTotal = pagedQuery.data?.pages[0]?.total ?? -1;
  const hasUnloaded =
    !pagedQuery.isPlaceholderData && Boolean(pagedQuery.hasNextPage);
  const loadAllPaged = useCallback(async (): Promise<Track[] | null> => {
    if (pagedQuery.isPlaceholderData || !pagedQuery.hasNextPage)
      return tracksRef.current;
    try {
      const fetcher = FETCHERS[collection];
      const total = await fetcher.count();
      const rows = await fetcher.page(Math.max(total, PAGE_SIZE), 0, sortMode);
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
    pagedQuery.hasNextPage,
    pagedQuery.isPlaceholderData,
    pagedQueryKey,
    showToast,
    sortMode,
  ]);
  const { bulk, missingCount, downloadDisabled, downloadAll } = useBulkDownload(
    tracks,
    hasUnloaded
      ? { loadAll: loadAllPaged, unloadedCount: Math.max(pagedTotal, 1) }
      : undefined,
  );
  const loadMorePaged = useCallback(() => {
    if (
      !pagedQuery.isPlaceholderData &&
      pagedQuery.hasNextPage &&
      !pagedQuery.isFetchingNextPage
    )
      void pagedQuery.fetchNextPage();
  }, [pagedQuery]);
  const handleTrackPress = useCallback(
    (track: Track, index: number) => {
      void playTrack(track, tracksRef.current, index);
    },
    [playTrack],
  );
  const playFolder = useCallback(
    (shuffle: boolean) => {
      if (!hasUnloaded) {
        void playCollection(tracksRef.current, shuffle);
        return;
      }
      void loadAllPaged().then((all) => {
        if (all && all.length > 0) void playCollection(all, shuffle);
      });
    },
    [hasUnloaded, loadAllPaged, playCollection],
  );
  const displayedCount =
    collection === "liked"
      ? likedCount
      : collection === "downloads"
        ? downloadedCount
        : pagedTotal >= 0
          ? pagedTotal
          : tracks.length;
  const removeAllDownloads = () => {
    if (downloadedCount === 0) return;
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
    if (displayedCount === 0) return;
    confirmClearSongCache({
      clearing: clearingCache,
      setClearing: setClearingCache,
    });
  };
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
          disabled: downloadedCount === 0,
          onPress: removeAllDownloads,
        }
      : collection === "cached"
        ? {
            label: clearingCache ? "Clearing..." : "Clear cache",
            accessibilityLabel: "Clear cached songs",
            disabled: displayedCount === 0 || clearingCache,
            onPress: confirmClearCache,
          }
        : undefined;
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      <FlashList
        data={tracks}
        keyExtractor={(track) => track.videoId}
        maintainVisibleContentPosition={{ disabled: true }}
        contentContainerStyle={{ paddingBottom: 48 }}
        onEndReached={loadMorePaged}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <TrackCollectionHeader
            className="w-full max-w-5xl self-center px-4 pb-3 pt-3"
            trackCount={displayedCount}
            metaSuffix={metaSuffix}
            sortMode={sortMode}
            onSortChange={setSortMode}
            onPlay={() => playFolder(false)}
            onShuffle={() => playFolder(true)}
            showDownloadAll={collection !== "downloads"}
            missingCount={missingCount}
            downloadDisabled={downloadDisabled}
            bulk={bulk}
            onDownloadAll={downloadAll}
            secondaryAction={secondaryAction}
          />
        }
        ListEmptyComponent={
          pagedQuery.error ? (
            <ErrorRetryCard
              title="Unable to load songs"
              message={pagedQuery.error.message || "Try again in a moment."}
              onRetry={() => void pagedQuery.refetch()}
            />
          ) : pagedQuery.isPending || pagedQuery.isPlaceholderData ? null : (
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
            <FolderTrackRow
              track={item}
              index={index}
              onPressTrack={handleTrackPress}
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
