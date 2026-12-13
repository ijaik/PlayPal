import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams } from "expo-router";
import { DownloadCloud, Trash2 } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { CollectionActionsBar } from "@/components/ui/collection-actions-bar";
import { ScreenShell } from "@/components/ui/screen-shell";
import { cn } from "@/lib/cn";
import { getHistoryCount, getHistoryPage } from "@/services/storage/database";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
type Collection = "liked" | "downloads" | "history";
type SortMode = "recent" | "title" | "artist";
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
  history: { title: "History", empty: "Songs you play will show up here." },
};
export default function LibraryFolderScreen() {
  const params = useLocalSearchParams<{ collection?: string }>();
  const collection: Collection =
    params.collection === "downloads" || params.collection === "history"
      ? params.collection
      : "liked";
  const meta = META[collection];
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(
    null,
  );
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const downloadedIds = useLibraryStore((s) => s.downloadedIds);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const deleteDownload = useLibraryStore((s) => s.deleteDownload);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const tokens = useThemeTokens();
  const historyQuery = useInfiniteQuery({
    queryKey: ["library", "history"],
    enabled: collection === "history",
    staleTime: 0,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const [tracks, total] = await Promise.all([
        getHistoryPage(PAGE_SIZE, pageParam),
        pageParam === 0 ? getHistoryCount() : Promise.resolve(-1),
      ]);
      return { tracks, total, nextOffset: pageParam + tracks.length };
    },
    getNextPageParam: (lastPage, allPages) => {
      const total = allPages[0]?.total ?? 0;
      const loaded = allPages.reduce((sum, p) => sum + p.tracks.length, 0);
      if (lastPage.tracks.length < PAGE_SIZE || loaded >= total) {
        return undefined;
      }
      return lastPage.nextOffset;
    },
  });
  const historyTracks = useMemo(() => {
    const pages = historyQuery.data?.pages ?? [];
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
  }, [historyQuery.data]);
  const tracks: Track[] = useMemo(() => {
    const base =
      collection === "liked"
        ? likedTracks
        : collection === "downloads"
          ? downloadedTracks
          : historyTracks;
    const sorted = [...base];
    if (sortMode === "title") {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortMode === "artist") {
      sorted.sort((a, b) => a.artistNames.localeCompare(b.artistNames));
    }
    return sorted;
  }, [collection, downloadedTracks, historyTracks, likedTracks, sortMode]);
  const loadMoreHistory = useCallback(() => {
    if (
      collection === "history" &&
      historyQuery.hasNextPage &&
      !historyQuery.isFetchingNextPage
    ) {
      void historyQuery.fetchNextPage();
    }
  }, [collection, historyQuery]);
  const downloadAll = () => {
    const missing = tracks.filter((track) => !downloadedIds.has(track.videoId));
    if (missing.length === 0) {
      Alert.alert(
        "Already offline",
        "Every song in this folder is downloaded.",
      );
      return;
    }
    Alert.alert(
      "Download all?",
      `${missing.length} songs will download one at a time. Keep the app open.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Download",
          onPress: () => {
            void (async () => {
              setBulk({ done: 0, total: missing.length });
              for (let i = 0; i < missing.length; i++) {
                await startDownload(missing[i]);
                setBulk({ done: i + 1, total: missing.length });
              }
              setBulk(null);
              void Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            })();
          },
        },
      ],
    );
  };
  const removeAllDownloads = () => {
    Alert.alert(
      "Remove all downloads?",
      "Downloaded files will be deleted from this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            void (async () => {
              for (const item of downloadedTracks) {
                await deleteDownload(item.videoId, item.download.localUri);
              }
            })();
          },
        },
      ],
    );
  };
  return (
    <ScreenShell>
      <Stack.Screen options={{ title: meta.title }} />
      <FlashList
        data={tracks}
        keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
        contentContainerStyle={{ paddingBottom: 48 }}
        onEndReached={loadMoreHistory}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View className="px-4 pb-3 pt-2">
            <View className="flex-row items-center justify-between">
              <View className="flex-1">
                <Text className="text-xs font-semibold text-muted">
                  {tracks.length} songs
                  {collection === "downloads" ? " offline" : ""}
                  {bulk ? ` - downloading ${bulk.done}/${bulk.total}` : ""}
                </Text>
              </View>
              {collection === "downloads" ? (
                <Pressable
                  onPress={removeAllDownloads}
                  accessibilityRole="button"
                  accessibilityLabel="Remove all downloads"
                  className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 active:bg-surface-elevated"
                >
                  <Trash2 size={14} color={tokens.danger} />
                  <Text className="text-xs font-semibold text-danger">
                    Remove all
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={downloadAll}
                  accessibilityRole="button"
                  accessibilityLabel="Download all songs in this folder"
                  className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 active:bg-surface-elevated"
                >
                  <DownloadCloud size={14} color={tokens.foreground} />
                  <Text className="text-xs font-semibold text-foreground">
                    Download all
                  </Text>
                </Pressable>
              )}
            </View>
            <CollectionActionsBar
              className="mt-3"
              playLabel="Play all"
              disabled={tracks.length === 0}
              playAccessibilityLabel="Play all songs"
              shuffleAccessibilityLabel="Shuffle all songs"
              onPlay={() => void playCollection(tracks, false)}
              onShuffle={() => void playCollection(tracks, true)}
            />
            <View className="mt-3 flex-row items-center gap-2">
              {(["recent", "title", "artist"] as const).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setSortMode(mode)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sortMode === mode }}
                  accessibilityLabel={`Sort by ${mode}`}
                  className={cn(
                    "min-h-11 justify-center rounded-full border px-3.5 py-2",
                    sortMode === mode
                      ? "border-primary bg-moment-soft"
                      : "border-border bg-surface",
                  )}
                >
                  <Text className="text-caption font-semibold text-foreground">
                    {mode === "recent"
                      ? "Recent"
                      : mode === "title"
                        ? "Title"
                        : "Artist"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View className="items-center px-6 py-16">
            <Text className="text-base font-bold text-foreground">
              Nothing here yet
            </Text>
            <Text className="mt-1 text-center text-xs text-muted">
              {meta.empty}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            className="mx-2"
            onPress={() => void playTrack(item, tracks, index)}
            onMorePress={setSheetTrack}
          />
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </ScreenShell>
  );
}
