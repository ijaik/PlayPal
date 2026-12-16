import { FlashList } from "@shopify/flash-list";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Dices,
  Download,
  ListMusic,
  Play,
  Settings2,
  Sparkles,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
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
import { RailCard } from "@/components/media/media-card";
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
import type { Track } from "@/types/music";
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Morning Moments";
  if (hour < 17) return "Afternoon Moments";
  if (hour < 21) return "Evening Moments";
  return "Late Night Moments";
}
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
  const { recentCols, isLargeFont } = useLayoutMetrics();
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
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["ytmusic", "home"] });
      const fresh = await fetchHomeFeed(selectedFilter, true);
      queryClient.setQueryData(ytmusicKeys.home(selectedFilter), fresh);
    } catch {
      await queryClient.refetchQueries({
        queryKey: ytmusicKeys.home(selectedFilter),
      });
    } finally {
      setRefreshing(false);
    }
  }, [queryClient, selectedFilter]);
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
                  className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-3.5 active:opacity-80"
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
                  className="h-11 w-11 items-center justify-center rounded-full bg-surface active:bg-surface-elevated"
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
                        "min-h-14 flex-row items-center gap-2.5 overflow-hidden rounded-xl bg-surface pr-2 active:bg-surface-elevated",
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
                          className="text-caption text-muted"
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
                  data={downloadedTracks.slice(0, 10)}
                  keyExtractor={(item) => `offline-${item.videoId}`}
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="gap-2 px-4"
                  renderItem={({ item, index }) => (
                    <RailCard
                      title={item.title}
                      subtitle={item.artistNames}
                      artworkUrl={
                        item.artworkThumbUrl || item.artworkUrl || undefined
                      }
                      accessibilityLabel={`Play ${item.title} offline`}
                      onPress={() =>
                        void playTrack(item, downloadedTracks, index)
                      }
                    />
                  )}
                />
              </View>
            ) : null}
            {localPlaylists.length > 0 ? (
              <View className="pt-2">
                <SectionHeader
                  title="Your Playlists"
                  subtitle="Made by you"
                  actionLabel="Library"
                  onActionPress={() => router.navigate("/(tabs)/library")}
                />
                <FlatList
                  horizontal
                  data={localPlaylists}
                  keyExtractor={(item) => `playlist-${item.id}`}
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="gap-2 px-4"
                  renderItem={({ item }) => (
                    <RailCard
                      title={item.name}
                      subtitle={`${item.trackCount} songs`}
                      artworkUrl={item.artworkUrl}
                      fallbackIcon={
                        <ListMusic size={28} color={tokens.primary} />
                      }
                      accessibilityLabel={`Open playlist ${item.name}`}
                      onPress={() =>
                        router.push({
                          pathname: "/local-playlist/[id]",
                          params: { id: String(item.id) },
                        })
                      }
                    />
                  )}
                />
              </View>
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
