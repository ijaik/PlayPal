import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { DownloadCloud, Trash2 } from "lucide-react-native";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { CollectionActionsBar } from "@/components/ui/collection-actions-bar";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ScreenShell } from "@/components/ui/screen-shell";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/cn";
import { confirmClearSongCache } from "@/lib/confirm-clear-cache";
import { formatTrackCount } from "@/lib/format";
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
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
type Collection = "liked" | "downloads" | "cached" | "history";
type SortMode = "recent" | "title" | "artist";
const PAGE_SIZE = 50;
const SORT_ITEMS = [
  { key: "recent" as const, label: "Recent" },
  { key: "title" as const, label: "Title" },
  { key: "artist" as const, label: "Artist" },
];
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
function HeaderActionPill({
  label,
  accessibilityLabel,
  icon,
  onPress,
  disabled = false,
  danger = false,
}: {
  label: string;
  accessibilityLabel: string;
  icon: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <PressableScale
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      containerClassName={cn(
        "min-h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2",
        disabled && "opacity-40",
      )}
    >
      {icon}
      <Text
        className={cn(
          "text-xs font-semibold",
          danger ? "text-danger" : "text-foreground",
        )}
      >
        {label}
      </Text>
    </PressableScale>
  );
}
export default function LibraryFolderScreen() {
  const params = useLocalSearchParams<{ collection?: string }>();
  const collection: Collection =
    params.collection === "downloads" ||
    params.collection === "cached" ||
    params.collection === "history"
      ? params.collection
      : "liked";
  const meta = META[collection];
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [clearingCache, setClearingCache] = useState(false);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const downloadedIds = useLibraryStore((s) => s.downloadedIds);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const clearDownloads = useLibraryStore((s) => s.clearDownloads);
  const clearCache = useLibraryStore((s) => s.clearCache);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const tokens = useThemeTokens();
  const screenOptions = useMemo(() => ({ title: meta.title }), [meta.title]);
  const isPagedCollection = collection === "history" || collection === "cached";
  const localPagedQuery = useInfiniteQuery({
    queryKey: ["library", collection],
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
    queryKey: ["library", "cached", "usage"],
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
  const tracks: Track[] = useMemo(() => {
    const base =
      collection === "liked"
        ? likedTracks
        : collection === "downloads"
          ? downloadedTracks
          : pagedTracks;
    const sorted = [...base];
    if (sortMode === "title")
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortMode === "artist")
      sorted.sort((a, b) => a.artistNames.localeCompare(b.artistNames));
    return sorted;
  }, [collection, downloadedTracks, likedTracks, pagedTracks, sortMode]);
  const missingDownloads = useMemo(
    () => tracks.filter((track) => !downloadedIds.has(track.videoId)),
    [tracks, downloadedIds],
  );
  const downloadAllDisabled =
    tracks.length === 0 || missingDownloads.length === 0 || bulk !== null;
  const loadMorePaged = useCallback(() => {
    if (
      isPagedCollection &&
      localPagedQuery.hasNextPage &&
      !localPagedQuery.isFetchingNextPage
    )
      void localPagedQuery.fetchNextPage();
  }, [isPagedCollection, localPagedQuery]);
  const downloadAll = () => {
    if (missingDownloads.length === 0 || bulk !== null) return;
    showDialog({
      title: "Download all?",
      message: `${formatTrackCount(missingDownloads.length)} will be saved to Downloads.`,
      cancelLabel: "Cancel",
      confirmLabel: "Download",
      onConfirm: () => {
        void (async () => {
          const total = missingDownloads.length;
          let failed = 0;
          setBulk({ done: 0, total });
          for (let i = 0; i < total; i++) {
            if (!mountedRef.current) return;
            try {
              const ok = await startDownload(missingDownloads[i]);
              if (!ok) failed += 1;
            } catch {
              failed += 1;
            }
            if (!mountedRef.current) return;
            setBulk({ done: i + 1, total });
          }
          if (!mountedRef.current) return;
          setBulk(null);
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
        })();
      },
    });
  };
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
      onConfirm: () => {
        setClearingCache(true);
        void clearCache()
          .then(() =>
            showToast({ message: "Song cache cleared", tone: "success" }),
          )
          .finally(() => setClearingCache(false));
      },
    });
  };
  const bulkRatio = bulk && bulk.total > 0 ? bulk.done / bulk.total : 0;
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
          <View className="w-full max-w-5xl self-center px-4 pb-3 pt-3">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="text-xs font-semibold text-muted">
                {formatTrackCount(tracks.length)}
                {collection === "downloads" ? " offline" : ""}
                {collection === "cached" && cachedUsage.bytes > 0
                  ? ` · ${formatBytes(cachedUsage.bytes)}`
                  : ""}
                {bulk ? ` · ${bulk.done}/${bulk.total}` : ""}
              </Text>
              <View className="flex-row flex-wrap items-center gap-2">
                {collection === "downloads" ? (
                  <HeaderActionPill
                    label="Remove all"
                    accessibilityLabel="Remove all downloads"
                    danger
                    disabled={downloadedTracks.length === 0}
                    icon={<Trash2 size={14} color={tokens.danger} />}
                    onPress={removeAllDownloads}
                  />
                ) : (
                  <>
                    {collection === "cached" ? (
                      <HeaderActionPill
                        label={clearingCache ? "Clearing..." : "Clear cache"}
                        accessibilityLabel="Clear cached songs"
                        danger
                        disabled={tracks.length === 0 || clearingCache}
                        icon={<Trash2 size={14} color={tokens.danger} />}
                        onPress={confirmClearCache}
                      />
                    ) : null}
                    <HeaderActionPill
                      label="Download all"
                      accessibilityLabel="Download all songs in this folder"
                      disabled={downloadAllDisabled}
                      icon={
                        <DownloadCloud
                          size={14}
                          color={
                            downloadAllDisabled
                              ? tokens.secondary
                              : tokens.foreground
                          }
                        />
                      }
                      onPress={downloadAll}
                    />
                  </>
                )}
              </View>
            </View>
            {bulk ? (
              <View className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                <View
                  style={{ width: `${Math.round(bulkRatio * 100)}%` }}
                  className="h-full rounded-full bg-primary"
                />
              </View>
            ) : null}
            <CollectionActionsBar
              className="mt-3"
              playLabel="Play all"
              disabled={tracks.length === 0}
              playAccessibilityLabel="Play all songs"
              shuffleAccessibilityLabel="Shuffle all songs"
              onPlay={() => void playCollection(tracks, false)}
              onShuffle={() => void playCollection(tracks, true)}
            />
            <View className="mt-3 self-start">
              <SegmentedControl
                items={SORT_ITEMS}
                value={sortMode}
                onChange={setSortMode}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          <View className="items-center px-6 py-16">
            <Text className="text-base font-bold text-foreground">
              Nothing here yet
            </Text>
            <Text className="mt-1 text-center text-xs font-medium text-muted">
              {meta.empty}
            </Text>
          </View>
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
