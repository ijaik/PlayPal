import { FlashList } from "@shopify/flash-list";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Dices, Download, Play, Settings, Sparkles } from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { ArtworkThumb } from "@/components/media/artwork-thumb";
import { HomeSectionView } from "@/components/media/home-section-view";
import { MediaRail } from "@/components/media/media-section-carousel";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { PlayPalWordmark } from "@/components/ui/playpal-logo";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  ErrorRetryCard,
  InlineRetryBanner,
  PillChip,
  SafeArea,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { formatTrackCount } from "@/lib/format";
import { refreshHomeFeed } from "@/services/ytmusic/api";
import { homeFeedQueryOptions, ytmusicKeys } from "@/services/ytmusic/queries";
import { discoverSurpriseQueue } from "@/services/ytmusic/surprise";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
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
  playTrack: (
    track: Track,
    newQueue?: Track[],
    startIndex?: number,
  ) => Promise<void>;
};
const OfflineRail = memo(function OfflineRail({
  tracks,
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
    <MediaRail
      title="Offline"
      subtitle="On this device"
      actionLabel="Open"
      containerClassName="pt-4"
      items={items}
      onActionPress={() =>
        router.navigate({
          pathname: "/library/[collection]",
          params: { collection: "downloads" },
        })
      }
      onItemPress={(item, index) => {
        if (item.track) void playTrack(item.track, tracks, index);
      }}
    />
  );
});
const PlaylistsRail = memo(function PlaylistsRail({
  localPlaylists,
}: {
  localPlaylists: LocalPlaylist[];
}) {
  const items = useMemo<MediaCardItem[]>(
    () =>
      localPlaylists.map((pl) => ({
        id: `playlist-${pl.id}`,
        kind: "playlist",
        title: pl.name,
        subtitle: formatTrackCount(pl.trackCount),
        artworkUrl: pl.artworkUrl ?? "",
        playlistId: String(pl.id),
      })),
    [localPlaylists],
  );
  return (
    <MediaRail
      title="Your Playlists"
      subtitle="Made by you"
      actionLabel="Library"
      containerClassName="pt-2"
      items={items}
      onActionPress={() => router.navigate("/(tabs)/library")}
      onItemPress={(item) =>
        router.push({
          pathname: "/local-playlist/[id]",
          params: { id: item.playlistId ?? "" },
        })
      }
    />
  );
});
export default function HomeScreen() {
  const queryClient = useQueryClient();
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const [refreshingFilter, setRefreshingFilter] = useState<
    string | null | undefined
  >(undefined);
  const [surpriseLoading, setSurpriseLoading] = useState(false);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const recentDownloads = useLibraryStore((s) => s.recentDownloads);
  const downloadedCount = useLibraryStore((s) => s.downloadedCount);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const showToast = useUiStore((s) => s.showToast);
  const { recentCols, isLargeFont, isExpanded } = useLayoutMetrics();
  const tokens = useThemeTokens();
  const recentSlice = recentHistory.slice(0, 4);
  const useSingleRowRecent = recentSlice.length === 1;
  const recentWidthClass =
    isLargeFont || useSingleRowRecent
      ? "w-full"
      : recentCols >= 4
        ? "w-[23.5%]"
        : recentCols === 3
          ? "w-[31.5%]"
          : "w-[48%]";
  const { data, isLoading, fetchStatus, error } = useQuery(
    homeFeedQueryOptions(selectedFilter),
  );
  const isPausedOffline = fetchStatus === "paused" && !data;
  const sections = useMemo(() => data?.sections ?? [], [data?.sections]);
  const filters = useMemo(() => data?.filters ?? [], [data?.filters]);
  const surpriseInFlightRef = useRef(false);
  const surpriseEpochRef = useRef(0);
  const refreshTokenRef = useRef(0);
  const refreshFilterRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const handleSurprise = useCallback(async () => {
    if (surpriseInFlightRef.current) return;
    surpriseInFlightRef.current = true;
    const myEpoch = ++surpriseEpochRef.current;
    const startedTrackId = usePlayerStore.getState().currentTrack?.videoId;
    const startedPlaying = usePlayerStore.getState().isPlaying;
    setSurpriseLoading(true);
    try {
      const { queue, currentTrack } = usePlayerStore.getState();
      const surpriseQueue = await discoverSurpriseQueue({
        queryClient,
        homeFilters: filters,
        homeSections: sections,
        queue,
        currentTrackId: currentTrack?.videoId,
      });
      const latest = usePlayerStore.getState();
      const userChangedTrack =
        latest.currentTrack?.videoId !== startedTrackId ||
        (!startedPlaying && latest.isPlaying);
      if (
        !mountedRef.current ||
        myEpoch !== surpriseEpochRef.current ||
        userChangedTrack
      )
        return;
      await playTrack(surpriseQueue[0], surpriseQueue, 0);
    } catch (err) {
      if (!mountedRef.current || myEpoch !== surpriseEpochRef.current) return;
      const message =
        err instanceof Error
          ? err.message
          : "Unable to discover a new song right now.";
      showToast({ message, tone: "warning" });
    } finally {
      if (myEpoch === surpriseEpochRef.current) {
        surpriseInFlightRef.current = false;
        if (mountedRef.current) setSurpriseLoading(false);
      }
    }
  }, [filters, playTrack, queryClient, sections, showToast]);
  const reloadFeed = useCallback(async () => {
    const activeFilter = selectedFilter ?? null;
    if (refreshFilterRef.current === activeFilter) return;
    const token = ++refreshTokenRef.current;
    refreshFilterRef.current = activeFilter;
    setRefreshingFilter(activeFilter);
    try {
      const fresh = await refreshHomeFeed(selectedFilter);
      queryClient.setQueryData(ytmusicKeys.home(selectedFilter), fresh);
    } catch (err) {
      if (token !== refreshTokenRef.current) return;
      const message =
        err instanceof Error ? err.message : "Unable to refresh feed.";
      showToast({ message, tone: "error" });
    } finally {
      if (token === refreshTokenRef.current) {
        refreshFilterRef.current = null;
        if (mountedRef.current) setRefreshingFilter(undefined);
      }
    }
  }, [queryClient, selectedFilter, showToast]);
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <FlashList
        data={sections}
        keyExtractor={(section) => section.id}
        contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshingFilter === (selectedFilter ?? null)}
            onRefresh={() => void reloadFeed()}
            colorsClassName="accent-primary"
            progressBackgroundColorClassName="accent-surface-elevated"
          />
        }
        ListHeaderComponent={
          <View className="w-full max-w-5xl self-center">
            <View className="flex-row items-center justify-between gap-2 px-4 pb-2 pt-3">
              <PlayPalWordmark className="flex-1" showTagline />
              <View className="shrink-0 flex-row items-center gap-2">
                <PressableScale
                  onPress={() => void handleSurprise()}
                  disabled={surpriseLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Discover a new song"
                  accessibilityState={{
                    busy: surpriseLoading,
                    disabled: surpriseLoading,
                  }}
                  hitSlop={4}
                  containerClassName={cn(
                    "min-h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-3.5",
                    surpriseLoading && "opacity-60",
                  )}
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
                </PressableScale>
                {!isExpanded ? (
                  <PressableScale
                    onPress={() => router.push("/settings")}
                    accessibilityRole="button"
                    accessibilityLabel="Open settings"
                    hitSlop={4}
                    containerClassName="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
                  >
                    <Settings size={18} color={tokens.foreground} />
                  </PressableScale>
                ) : null}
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
            {selectedFilter === null && recentSlice.length > 0 ? (
              <View className="px-4 pt-2">
                <View className="mb-2.5 flex-row items-center justify-between">
                  <Text className="text-lg font-bold tracking-tight text-foreground">
                    {getGreeting()}
                  </Text>
                  <PressableScale
                    onPress={() => void playCollection(recentHistory)}
                    accessibilityRole="button"
                    accessibilityLabel="Resume recent listening"
                    hitSlop={4}
                    containerClassName="min-h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5"
                  >
                    <Play
                      size={12}
                      color={tokens.primary}
                      fill={tokens.primary}
                    />
                    <Text className="text-xs font-semibold text-foreground">
                      Resume
                    </Text>
                  </PressableScale>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {recentSlice.map((t) => (
                    <Pressable
                      key={t.videoId}
                      onPress={() => void playTrack(t, recentHistory)}
                      accessibilityRole="button"
                      accessibilityLabel={`Play ${t.title} by ${t.artistNames}`}
                      className={cn(
                        recentWidthClass,
                        "min-h-14 flex-row items-center gap-2.5 overflow-hidden rounded-2xl border border-border bg-surface pr-3 active:bg-surface-elevated",
                      )}
                    >
                      <ArtworkThumb
                        uri={t.artworkThumbUrl || t.artworkUrl}
                        recyclingKey={t.videoId}
                        fallbackColor={tokens.secondary}
                        className="h-14 w-14"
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
                          className="mt-0.5 text-caption font-medium text-muted"
                        >
                          {t.artistNames}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            {recentDownloads.length > 0 ? (
              <OfflineRail tracks={recentDownloads} playTrack={playTrack} />
            ) : null}
            {localPlaylists.length > 0 ? (
              <PlaylistsRail localPlaylists={localPlaylists} />
            ) : null}
            {isLoading && sections.length === 0 ? (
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
            {(isPausedOffline || error) && sections.length === 0 ? (
              <ErrorRetryCard
                title={
                  isPausedOffline
                    ? "You are offline"
                    : "You are offline or rate-limited"
                }
                message={
                  isPausedOffline
                    ? "Connect to load online moments, or listen to saved music."
                    : error?.message || "Unable to reach YouTube Music."
                }
                onRetry={() => void reloadFeed()}
                extraAction={
                  downloadedCount > 0 ? (
                    <Pressable
                      onPress={() =>
                        router.navigate({
                          pathname: "/library/[collection]",
                          params: { collection: "downloads" },
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Open offline downloads"
                      className="min-h-12 flex-row items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-4 py-2.5"
                    >
                      <Download size={14} color={tokens.foreground} />
                      <Text className="text-xs font-semibold text-foreground">
                        Offline ({downloadedCount})
                      </Text>
                    </Pressable>
                  ) : null
                }
              />
            ) : null}
            {error && sections.length > 0 ? (
              <InlineRetryBanner
                message="Could not refresh feed. Showing saved moments."
                onRetry={() => void reloadFeed()}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !isPausedOffline && !error && data ? (
            <View className="items-center px-6 py-16">
              <Text className="text-base font-bold text-foreground">
                No moments found
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                Try another filter or pull down to refresh.
              </Text>
              {selectedFilter !== null ? (
                <PressableScale
                  onPress={() => setSelectedFilter(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Reset filter to For You"
                  containerClassName="mt-4 min-h-12 justify-center rounded-full bg-primary px-5 py-2.5"
                >
                  <Text className="text-xs font-bold text-primary-foreground">
                    Show For You
                  </Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item: section }) => (
          <View className="w-full max-w-5xl self-center">
            <HomeSectionView section={section} onMorePress={setSheetTrack} />
          </View>
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
