import { FlashList } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  Dices,
  Download,
  ListMusic,
  Play,
  Settings2,
  Sparkles,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { MediaCard, RailCard } from "@/components/media/media-card";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PlayPalWordmark } from "@/components/ui/playpal-logo";
import {
  ErrorRetryCard,
  ExpoImage,
  PillChip,
  SafeArea,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { openMediaCard } from "@/lib/navigation";
import { useLayoutMetrics } from "@/lib/use-layout-metrics";
import { useThemeColor } from "@/lib/use-theme-color";
import { fetchHomeFeed } from "@/services/ytmusic/api";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { HomeSection, Track } from "@/types/music";
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Morning Moments";
  if (hour < 17) return "Afternoon Moments";
  if (hour < 21) return "Evening Moments";
  return "Late Night Moments";
}
export default function HomeScreen() {
  const filterCacheRef = useRef(new Map<string, HomeSection[]>());
  const lastRefreshTickRef = useRef(0);
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [filters, setFilters] = useState<string[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const { recentCols, isLargeFont } = useLayoutMetrics();
  const recentWidthClass = isLargeFont
    ? "w-full"
    : recentCols >= 4
      ? "w-[23.5%]"
      : recentCols === 3
        ? "w-[31.5%]"
        : "w-[48.8%]";
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  const cacheKey = selectedFilter ?? "__base__";
  const requestKey = `${cacheKey}:${refreshTick}`;
  const loading = loadedKey !== requestKey;
  const playRandom = useCallback(() => {
    const pools: Track[][] = [
      downloadedTracks,
      recentHistory,
      likedTracks,
      sections.flatMap((section) =>
        section.items
          .map((item) => item.track)
          .filter((track): track is Track => Boolean(track)),
      ),
    ];
    const pool = pools.find((items) => items.length > 0) ?? [];
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const queue = [
      pick,
      ...pool.filter((track) => track.videoId !== pick.videoId),
    ];
    void playTrack(pick, queue, 0);
  }, [downloadedTracks, likedTracks, playTrack, recentHistory, sections]);
  const reloadFeed = useCallback(() => {
    filterCacheRef.current.clear();
    setRefreshing(true);
    setError(null);
    setRefreshTick((n) => n + 1);
  }, []);
  const selectFilter = useCallback(
    (nextFilter: string | null) => {
      if (nextFilter === selectedFilter) return;
      const nextCacheKey = nextFilter ?? "__base__";
      const nextRequestKey = `${nextCacheKey}:${refreshTick}`;
      setSelectedFilter(nextFilter);
      setError(null);
      const cached = filterCacheRef.current.get(nextCacheKey);
      if (cached) {
        setSections(cached);
        setLoadedKey(nextRequestKey);
        return;
      }
      setSections([]);
    },
    [selectedFilter, refreshTick],
  );
  useEffect(() => {
    const forceRefresh = refreshTick !== lastRefreshTickRef.current;
    lastRefreshTickRef.current = refreshTick;
    if (!forceRefresh && filterCacheRef.current.has(cacheKey)) {
      return;
    }
    let active = true;
    void fetchHomeFeed(selectedFilter, forceRefresh)
      .then((feed) => {
        if (!active) return;
        const resolvedFilter =
          selectedFilter && feed.filters.includes(selectedFilter)
            ? selectedFilter
            : null;
        const resolvedKey = resolvedFilter ?? "__base__";
        filterCacheRef.current.set(resolvedKey, feed.sections);
        setSections(feed.sections);
        setFilters(feed.filters);
        setError(null);
        if (selectedFilter && !resolvedFilter) {
          setSelectedFilter(null);
        }
        setLoadedKey(`${resolvedKey}:${refreshTick}`);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to reach YouTube Music.",
        );
        setLoadedKey(requestKey);
      })
      .finally(() => {
        if (active) {
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [cacheKey, requestKey, selectedFilter, refreshTick]);
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <FlashList
        data={sections}
        keyExtractor={(section) => section.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={reloadFeed}
            colorsClassName="accent-primary"
          />
        }
        ListHeaderComponent={
          <View>
            <View className="flex-row items-center justify-between gap-2 px-4 pb-2 pt-3">
              <PlayPalWordmark className="flex-1" showTagline />
              <View className="shrink-0 flex-row items-center gap-2">
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    playRandom();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Play a random song"
                  hitSlop={4}
                  className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-3.5 active:opacity-80"
                >
                  <Dices size={17} color={primaryFg} />
                  <Text
                    numberOfLines={1}
                    className="text-xs font-bold leading-4 text-primary-foreground"
                  >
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
                  <Settings2 size={18} color={fgColor} />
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
                      color={selectedFilter === null ? primaryFg : primaryColor}
                    />
                  }
                  onPress={() => selectFilter(null)}
                />
                {filters.slice(0, 8).map((f) => (
                  <PillChip
                    key={f}
                    label={f}
                    selected={selectedFilter === f}
                    onPress={() => selectFilter(f)}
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
                    <Play size={12} color={primaryColor} fill={primaryColor} />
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
                      className={`${recentWidthClass} min-h-14 flex-row items-center gap-2.5 overflow-hidden rounded-xl bg-surface pr-2 active:bg-surface-elevated`}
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
                          className="text-[11px] text-muted"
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
                        <ListMusic size={28} color={primaryColor} />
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
            {loading && sections.length === 0 ? (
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
                message={error}
                onRetry={reloadFeed}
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
                      <Download size={14} color={fgColor} />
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
        renderItem={({ item: section }) => {
          const sectionTracks = section.items
            .map((it) => it.track)
            .filter((t): t is Track => Boolean(t));
          if (section.layout === "tracks" && sectionTracks.length > 0) {
            return (
              <View>
                <SectionHeader
                  title={section.title}
                  subtitle={section.strapline}
                  actionLabel="Play all"
                  onActionPress={() => void playCollection(sectionTracks)}
                />
                <View className="px-2">
                  {sectionTracks.slice(0, 6).map((track, idx) => (
                    <TrackRow
                      key={track.videoId}
                      track={track}
                      onPress={() => void playTrack(track, sectionTracks, idx)}
                      onMorePress={setSheetTrack}
                    />
                  ))}
                </View>
              </View>
            );
          }
          return (
            <View>
              <SectionHeader
                title={section.title}
                subtitle={section.strapline}
              />
              <FlatList
                horizontal
                data={section.items}
                keyExtractor={(item, idx) => `${section.id}-${item.id}-${idx}`}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3.5 px-4"
                renderItem={({ item }) => (
                  <MediaCard
                    item={item}
                    onPress={() => openMediaCard(item, sectionTracks)}
                  />
                )}
              />
            </View>
          );
        }}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
