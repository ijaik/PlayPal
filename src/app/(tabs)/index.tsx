import { router } from 'expo-router';
import { Download, Play, Settings2, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { PlayPalWordmark } from '@/components/ui/playpal-logo';
import {
  ErrorRetryCard,
  ExpoImage,
  PillChip,
  SafeArea,
  SectionHeader,
  SkeletonBlock,
} from '@/components/ui/primitives';
import { openMediaCard } from '@/lib/navigation';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchHomeFeed } from '@/services/ytmusic/api';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { HomeSection, Track } from '@/types/music';
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Morning Moments';
  if (hour < 17) return 'Afternoon Moments';
  if (hour < 21) return 'Evening Moments';
  return 'Late Night Moments';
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
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  const cacheKey = selectedFilter ?? '__base__';
  const requestKey = `${cacheKey}:${refreshTick}`;
  const loading = loadedKey !== requestKey;
  const reloadFeed = useCallback(() => {
    filterCacheRef.current.clear();
    setRefreshing(true);
    setError(null);
    setRefreshTick((n) => n + 1);
  }, []);
  const selectFilter = useCallback(
    (nextFilter: string | null) => {
      if (nextFilter === selectedFilter) return;
      const nextCacheKey = nextFilter ?? '__base__';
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
    [selectedFilter, refreshTick]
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
          selectedFilter && feed.filters.includes(selectedFilter) ? selectedFilter : null;
        const resolvedKey = resolvedFilter ?? '__base__';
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
        setError(err instanceof Error ? err.message : 'Unable to reach YouTube Music.');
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
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-6"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={reloadFeed}
            colorsClassName="accent-primary"
          />
        }
      >
        <View className="flex-row items-center justify-between px-4 pb-2 pt-3">
          <PlayPalWordmark showTagline />
          <Pressable
            onPress={() => router.push('/settings')}
            className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-elevated"
          >
            <Settings2 size={18} color={fgColor} />
          </Pressable>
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
              icon={<Sparkles size={13} color={selectedFilter === null ? primaryFg : primaryColor} />}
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
                className="flex-row items-center gap-1 rounded-full bg-surface-elevated px-3 py-1 active:opacity-80"
              >
                <Play size={12} color={primaryColor} fill={primaryColor} />
                <Text className="text-xs font-semibold text-foreground">Resume</Text>
              </Pressable>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {recentHistory.slice(0, 4).map((t) => (
                <Pressable
                  key={t.videoId}
                  onPress={() => void playTrack(t, recentHistory)}
                  className="w-[48.8%] flex-row items-center gap-2.5 overflow-hidden rounded-xl border border-border bg-surface pr-2 active:bg-surface-elevated"
                >
                  <ExpoImage
                    source={{ uri: t.artworkThumbUrl || t.artworkUrl }}
                    className="h-12 w-12 bg-surface-elevated"
                    contentFit="cover"
                  />
                  <View className="flex-1">
                    <Text numberOfLines={1} className="text-xs font-bold text-foreground">
                      {t.title}
                    </Text>
                    <Text numberOfLines={1} className="text-[11px] text-muted">
                      {t.artistNames}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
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
                  onPress={() => router.push('/(tabs)/library')}
                  className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-4 py-2.5"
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
        {sections.map((section) => {
          const sectionTracks = section.items
            .map((it) => it.track)
            .filter((t): t is Track => Boolean(t));
          if (section.layout === 'tracks' && sectionTracks.length > 0) {
            return (
              <View key={section.id}>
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
            <View key={section.id}>
              <SectionHeader title={section.title} subtitle={section.strapline} />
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
        })}
      </ScrollView>
      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
