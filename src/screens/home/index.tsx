import { FlashList } from "@shopify/flash-list";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Dices,
  Download,
  Play,
  Settings2,
  Sparkles,
} from "lucide-react-native";
import { memo, useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { MediaCard } from "@/components/media/media-card";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { PlayPalWordmark } from "@/components/ui/playpal-logo";
import {
  ErrorRetryCard,
  ExpoImage,
  PillChip,
  SafeArea,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { fetchHomeFeed } from "@/services/ytmusic/api";
import { homeFeedQueryOptions, ytmusicKeys } from "@/services/ytmusic/queries";
import { discoverSurpriseQueue } from "@/services/ytmusic/surprise";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type {
  DownloadRecord,
  LocalPlaylist,
  MediaCardItem,
  Track,
} from "@/types/music";
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Morning Moments";
  if (hour < 17) return "Afternoon Moments";
  if (hour < 21) return "Evening Moments";
  return "Late Night Moments";
}
type OfflineRailProps = {
  tracks: (Track & { download: DownloadRecord })[];
  cardWidth: number;
  playTrack: (
    track: Track,
    newQueue?: Track[],
    startIndex?: number,
  ) => Promise<void>;
};
const OfflineRail = memo(function OfflineRail({
  tracks,
  cardWidth,
  playTrack,
}: OfflineRailProps) {
  const items = useMemo<MediaCardItem[]>(
    () =>
      tracks.slice(0, 10).map((track) => ({
        id: `offline-${track.videoId}`,
        kind: "song",
        title: track.title,
        subtitle: track.artistNames,
        artworkUrl: track.artworkThumbUrl || track.artworkUrl || "",
        videoId: track.videoId,
        track,
      })),
    [tracks],
  );
  return (
    <View className="pt-4">
      <SectionHeader
        title="Offline"
        subtitle="On this device"
        actionLabel="Open"
        onActionPress={() =>
          router.navigate({
            pathname: "/library/[collection]",
            params: { collection: "downloads" },
          })
        }
      />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3 px-4"
        renderItem={({ item, index }) => (
          <MediaCard
            item={item}
            cardWidth={cardWidth}
            onPress={() => {
              if (item.track) {
                void playTrack(item.track, tracks, index);
              }
            }}
          />
        )}
      />
    </View>
  );
});
const PlaylistsRail = memo(function PlaylistsRail({
  localPlaylists,
  cardWidth,
}: {
  localPlaylists: LocalPlaylist[];
  cardWidth: number;
}) {
  const items = useMemo<MediaCardItem[]>(
    () =>
      localPlaylists.map((pl) => ({
        id: `playlist-${pl.id}`,
        kind: "playlist",
        title: pl.name,
        subtitle: `${pl.trackCount} songs`,
        artworkUrl: pl.artworkUrl ?? "",
        playlistId: String(pl.id),
      })),
    [localPlaylists],
  );
  return (
    <View className="pt-2">
      <SectionHeader
        title="Your Playlists"
        subtitle="Made by you"
        actionLabel="Library"
        onActionPress={() => router.navigate("/(tabs)/library")}
      />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3 px-4"
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            cardWidth={cardWidth}
            onPress={() =>
              router.push({
                pathname: "/local-playlist/[id]",
                params: { id: item.playlistId ?? "" },
              })
            }
          />
        )}
      />
    </View>
  );
});
export default function HomeScreen() {
  const queryClient = useQueryClient();
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [surpriseLoading, setSurpriseLoading] = useState(false);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const { recentCols, isLargeFont, cardWidth } = useLayoutMetrics();
  const tokens = useThemeTokens();
  const recentWidthClass = isLargeFont
    ? "w-full"
    : recentCols >= 4
      ? "w-[23.5%]"
      : recentCols === 3
        ? "w-[31.5%]"
        : "w-[48.8%]";
  const { data, isPending, error } = useQuery(
    homeFeedQueryOptions(selectedFilter),
  );
  const sections = useMemo(() => data?.sections ?? [], [data?.sections]);
  const filters = useMemo(() => data?.filters ?? [], [data?.filters]);
  const handleSurprise = useCallback(async () => {
    if (surpriseLoading) return;
    setSurpriseLoading(true);
    try {
      const { likedTracks } = useLibraryStore.getState();
      const { queue, currentTrack } = usePlayerStore.getState();
      const surpriseQueue = await discoverSurpriseQueue({
        queryClient,
        homeFilters: filters,
        homeSections: sections,
        downloadedTracks,
        recentHistory,
        likedTracks,
        queue,
        currentTrackId: currentTrack?.videoId,
      });
      await playTrack(surpriseQueue[0], surpriseQueue, 0);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to discover a new song right now.";
      Alert.alert("Surprise unavailable", message);
    } finally {
      setSurpriseLoading(false);
    }
  }, [
    downloadedTracks,
    filters,
    playTrack,
    queryClient,
    recentHistory,
    sections,
    surpriseLoading,
  ]);
  const reloadFeed = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const fresh = await fetchHomeFeed(selectedFilter, true);
      queryClient.setQueryData(ytmusicKeys.home(selectedFilter), fresh);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to refresh feed.";
      Alert.alert("Unable to refresh", message);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient, refreshing, selectedFilter]);
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <FlashList
        data={sections}
        keyExtractor={(section) => section.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void reloadFeed()}
            colorsClassName="accent-primary"
            progressBackgroundColorClassName="accent-surface-elevated"
          />
        }
        ListHeaderComponent={
          <View>
            <View className="flex-row items-center justify-between gap-2 px-4 pb-2 pt-3">
              <PlayPalWordmark className="flex-1" showTagline />
              <View className="shrink-0 flex-row items-center gap-2">
                <Pressable
                  onPress={() => void handleSurprise()}
                  disabled={surpriseLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Discover a new song"
                  accessibilityState={{ busy: surpriseLoading }}
                  hitSlop={4}
                  className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-3.5 active:opacity-80 disabled:opacity-60"
                >
                  {surpriseLoading ? (
                    <ActivityIndicator
                      size="small"
                      colorClassName="accent-primary-foreground"
                    />
                  ) : (
                    <Dices size={17} color={tokens.primaryForeground} />
                  )}
                  <Text className="text-xs font-bold leading-4 text-primary-foreground">
                    Surprise
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push("/settings")}
                  accessibilityRole="button"
                  accessibilityLabel="Open settings"
                  hitSlop={4}
                  className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-elevated"
                >
                  <Settings2 size={18} color={tokens.foreground} />
                </Pressable>
              </View>
            </View>
            {filters.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 px-4 py-2.5"
              >
                <PillChip
                  label="For You"
                  selected={selectedFilter === null}
                  icon={
                    <Sparkles
                      size={13}
                      color={
                        selectedFilter === null
                          ? tokens.primaryForeground
                          : tokens.primary
                      }
                    />
                  }
                  onPress={() => setSelectedFilter(null)}
                />
                {filters.slice(0, 8).map((f) => (
                  <PillChip
                    key={f}
                    label={f}
                    selected={selectedFilter === f}
                    onPress={() => setSelectedFilter(f)}
                  />
                ))}
              </ScrollView>
            ) : null}
            {selectedFilter === null && recentHistory.length > 0 ? (
              <View className="px-4 pt-2">
                <View className="mb-2.5 flex-row items-center justify-between">
                  <Text className="text-base font-bold tracking-tight text-foreground">
                    {getGreeting()}
                  </Text>
                  <Pressable
                    onPress={() => void playCollection(recentHistory)}
                    accessibilityRole="button"
                    accessibilityLabel="Resume recent listening"
                    hitSlop={4}
                    className="min-h-11 flex-row items-center gap-1 rounded-full bg-surface-elevated px-3 py-1 active:opacity-80"
                  >
                    <Play
                      size={12}
                      color={tokens.primary}
                      fill={tokens.primary}
                    />
                    <Text className="text-xs font-semibold text-foreground">
                      Resume
                    </Text>
                  </Pressable>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {recentHistory.slice(0, 4).map((t) => (
                    <Pressable
                      key={t.videoId}
                      onPress={() => void playTrack(t, recentHistory)}
                      accessibilityRole="button"
                      accessibilityLabel={`Play ${t.title} by ${t.artistNames}`}
                      className={cn(
                        recentWidthClass,
                        "min-h-14 flex-row items-center gap-2.5 overflow-hidden rounded-xl border border-border bg-surface pr-2 active:bg-surface-elevated",
                      )}
                    >
                      <ExpoImage
                        source={{ uri: t.artworkThumbUrl || t.artworkUrl }}
                        className="h-12 w-12 bg-surface-elevated"
                        contentFit="cover"
                      />
                      <View className="flex-1 py-1.5">
                        <Text
                          numberOfLines={isLargeFont ? 2 : 1}
                          className="text-xs font-bold text-foreground"
                        >
                          {t.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="font-sans text-caption text-muted"
                        >
                          {t.artistNames}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            {downloadedTracks.length > 0 ? (
              <OfflineRail
                tracks={downloadedTracks}
                cardWidth={cardWidth}
                playTrack={playTrack}
              />
            ) : null}
            {localPlaylists.length > 0 ? (
              <PlaylistsRail
                localPlaylists={localPlaylists}
                cardWidth={cardWidth}
              />
            ) : null}
            {isPending && sections.length === 0 ? (
              <View className="gap-5 px-4 pt-6">
                <SkeletonBlock className="h-6 w-44" />
                <View className="flex-row gap-3">
                  <SkeletonBlock className="h-44 w-36" />
                  <SkeletonBlock className="h-44 w-36" />
                  <SkeletonBlock className="h-44 w-36" />
                </View>
                <SkeletonBlock className="h-6 w-36" />
                <SkeletonBlock className="h-16 w-full" />
                <SkeletonBlock className="h-16 w-full" />
              </View>
            ) : null}
            {error && sections.length === 0 ? (
              <ErrorRetryCard
                title="You are offline or rate-limited"
                message={error.message || "Unable to reach YouTube Music."}
                onRetry={() => void reloadFeed()}
                extraAction={
                  downloadedTracks.length > 0 ? (
                    <Pressable
                      onPress={() =>
                        router.navigate({
                          pathname: "/library/[collection]",
                          params: { collection: "downloads" },
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Open offline downloads"
                      className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-4 py-2.5"
                    >
                      <Download size={14} color={tokens.foreground} />
                      <Text className="text-xs font-semibold text-foreground">
                        Offline ({downloadedTracks.length})
                      </Text>
                    </Pressable>
                  ) : null
                }
              />
            ) : null}
          </View>
        }
        renderItem={({ item: section }) => (
          <HomeSectionView section={section} onMorePress={setSheetTrack} />
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
