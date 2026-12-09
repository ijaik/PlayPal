import { router } from 'expo-router';
import { Download, Play, RefreshCw, Settings2, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View, FlatList, Pressable } from 'react-native';

import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { PlayPalWordmark } from '@/components/ui/playpal-logo';
import {
  ExpoImage,
  PillChip,
  SafeArea,
  SectionHeader,
  SkeletonBlock,
} from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchHomeFeed } from '@/services/ytmusic/api';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { HomeSection, MediaCardItem, Track } from '@/types/music';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Morning Moments';
  if (hour < 17) return 'Afternoon Moments';
  if (hour < 21) return 'Evening Moments';
  return 'Late Night Moments';
}

export default function HomeScreen() {
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [filters, setFilters] = useState<string[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);

  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);

  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');

  const loadFeed = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const feed = await fetchHomeFeed();
      setSections(feed.sections);
      setFilters(feed.filters);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach YouTube Music.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchHomeFeed()
      .then((feed) => {
        if (!active) return;
        setSections(feed.sections);
        setFilters(feed.filters);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach YouTube Music.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCardPress = (item: MediaCardItem, siblingTracks: Track[]) => {
    if (item.track) {
      const idx = siblingTracks.findIndex((t) => t.videoId === item.track?.videoId);
      void playTrack(item.track, siblingTracks.length > 0 ? siblingTracks : [item.track], Math.max(0, idx));
      return;
    }
    if (item.kind === 'album' && item.browseId) {
      router.push({ pathname: '/album/[id]', params: { id: item.browseId } });
      return;
    }
    if (item.kind === 'playlist' && (item.playlistId || item.browseId)) {
      router.push({
        pathname: '/playlist/[id]',
        params: { id: item.playlistId ?? item.browseId ?? item.id },
      });
      return;
    }
    if (item.kind === 'artist' && item.browseId) {
      router.push({ pathname: '/artist/[id]', params: { id: item.browseId } });
    }
  };

  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-6"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadFeed()}
            tintColorClassName="accent-primary"
            colorsClassName="accent-primary"
          />
        }
      >
        {/* Brand Header */}
        <View className="flex-row items-center justify-between px-4 pb-2 pt-3">
          <PlayPalWordmark showTagline />
          <Pressable
            onPress={() => router.push('/settings')}
            className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-elevated"
          >
            <Settings2 size={18} color={fgColor} />
          </Pressable>
        </View>

        {/* Mood filter pills */}
        {filters.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-4 py-2.5"
          >
            <PillChip
              label="For You"
              selected={selectedFilter === null}
              icon={<Sparkles size={13} color={selectedFilter === null ? '#0B0B0F' : primaryColor} />}
              onPress={() => setSelectedFilter(null)}
            />
            {filters.slice(0, 6).map((f) => (
              <PillChip
                key={f}
                label={f}
                selected={selectedFilter === f}
                onPress={() => {
                  setSelectedFilter(f);
                  router.push({ pathname: '/(tabs)/search', params: { q: `${f} music` } });
                }}
              />
            ))}
          </ScrollView>
        ) : null}

        {/* Recent Moments Quick Resume Grid */}
        {recentHistory.length > 0 ? (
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

        {/* Loading skeletons */}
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

        {/* Error / Offline State */}
        {error && sections.length === 0 ? (
          <View className="mx-4 mt-6 rounded-3xl border border-border bg-surface p-5">
            <Text className="text-base font-bold text-foreground">You are offline or rate-limited</Text>
            <Text className="mt-1 text-xs leading-5 text-muted">{error}</Text>
            <View className="mt-4 flex-row gap-2.5">
              <Pressable
                onPress={() => void loadFeed()}
                className="flex-row items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 active:opacity-85"
              >
                <RefreshCw size={14} color="#0B0B0F" />
                <Text className="text-xs font-bold text-primary-foreground">Retry Feed</Text>
              </Pressable>
              {downloadedTracks.length > 0 ? (
                <Pressable
                  onPress={() => router.push('/(tabs)/library')}
                  className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-4 py-2.5"
                >
                  <Download size={14} color={fgColor} />
                  <Text className="text-xs font-semibold text-foreground">
                    Offline ({downloadedTracks.length})
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* YouTube Music Home Sections */}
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
                    onPress={() => handleCardPress(item, sectionTracks)}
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
