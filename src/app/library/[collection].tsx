import { FlashList } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { DownloadCloud, Play, Shuffle, Trash2 } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { DetailScaffold } from "@/components/ui/detail-scaffold";
import { useThemeColor } from "@/lib/use-theme-color";
import { getHistoryCount, getHistoryPage } from "@/services/storage/database";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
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
  const [historyTracks, setHistoryTracks] = useState<Track[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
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
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  const dangerColor = useThemeColor("--color-danger", "#F07878");
  useEffect(() => {
    if (collection !== "history") return;
    let active = true;
    void Promise.all([getHistoryPage(PAGE_SIZE, 0), getHistoryCount()]).then(
      ([tracks, total]) => {
        if (!active) return;
        setHistoryTracks(tracks);
        setHistoryTotal(total);
      },
    );
    return () => {
      active = false;
    };
  }, [collection]);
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
      collection !== "history" ||
      loadingMore ||
      historyTracks.length >= historyTotal
    )
      return;
    setLoadingMore(true);
    void getHistoryPage(PAGE_SIZE, historyTracks.length)
      .then((page) => {
        setHistoryTracks((prev) => {
          const seen = new Set(prev.map((track) => track.videoId));
          return [...prev, ...page.filter((track) => !seen.has(track.videoId))];
        });
      })
      .finally(() => setLoadingMore(false));
  }, [collection, historyTracks.length, historyTotal, loadingMore]);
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
    <DetailScaffold title={meta.title}>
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
                  <Trash2 size={14} color={dangerColor} />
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
                  <DownloadCloud size={14} color={fgColor} />
                  <Text className="text-xs font-semibold text-foreground">
                    Download all
                  </Text>
                </Pressable>
              )}
            </View>
            <View className="mt-3 flex-row items-center gap-2">
              <Pressable
                onPress={() => void playCollection(tracks, false)}
                disabled={tracks.length === 0}
                accessibilityRole="button"
                accessibilityLabel="Play all songs"
                className="min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-5 py-2.5 active:opacity-85"
              >
                <Play size={16} color={primaryFg} fill={primaryFg} />
                <Text className="text-xs font-bold text-primary-foreground">
                  Play all
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void playCollection(tracks, true)}
                disabled={tracks.length === 0}
                accessibilityRole="button"
                accessibilityLabel="Shuffle all songs"
                className="min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 active:bg-surface-elevated"
              >
                <Shuffle size={16} color={fgColor} />
                <Text className="text-xs font-bold text-foreground">
                  Shuffle
                </Text>
              </Pressable>
            </View>
            <View className="mt-3 flex-row items-center gap-2">
              {(["recent", "title", "artist"] as const).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setSortMode(mode)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sortMode === mode }}
                  accessibilityLabel={`Sort by ${mode}`}
                  className={`min-h-11 justify-center rounded-full border px-3.5 py-2 ${
                    sortMode === mode
                      ? "border-primary bg-moment-soft"
                      : "border-border bg-surface"
                  }`}
                >
                  <Text className="text-[11px] font-semibold text-foreground">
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
    </DetailScaffold>
  );
}
