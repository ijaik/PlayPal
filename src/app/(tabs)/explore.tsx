import { router } from 'expo-router';
import { Flame, Music, Sparkles, TrendingUp } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import {
  ErrorRetryCard,
  SafeArea,
  SectionHeader,
  SkeletonBlock,
} from '@/components/ui/primitives';
import { openMediaCard } from '@/lib/navigation';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchExplore } from '@/services/ytmusic/api';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { ExploreData, Track } from '@/types/music';
const MOOD_ACCENTS = [
  'border-amber-500/40 bg-amber-500/12',
  'border-sky-500/40 bg-sky-500/12',
  'border-rose-500/40 bg-rose-500/12',
  'border-emerald-500/40 bg-emerald-500/12',
  'border-violet-500/40 bg-violet-500/12',
  'border-orange-500/40 bg-orange-500/12',
];
export default function ExploreScreen() {
  const [data, setData] = useState<ExploreData>({ sections: [], moods: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const reloadExplore = useCallback(() => {
    setRefreshing(true);
    setError(null);
    setRefreshTick((n) => n + 1);
  }, []);
  useEffect(() => {
    let active = true;
    void fetchExplore()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load Explore.');
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);
  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-8"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={reloadExplore}
            tintColorClassName="accent-primary"
            colorsClassName="accent-primary"
          />
        }
      >
        <View className="px-4 pb-2 pt-3">
          <Text className="text-xs font-bold uppercase tracking-widest text-primary">
            Discover
          </Text>
          <Text className="text-2xl font-extrabold tracking-tight text-foreground">
            Explore Moments
          </Text>
        </View>
        <View className="flex-row gap-2.5 px-4 pt-3">
          <Pressable
            onPress={() => router.push({ pathname: '/(tabs)/search', params: { q: 'Top Global Songs' } })}
            className="flex-1 flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-3.5 active:bg-surface-elevated"
          >
            <TrendingUp size={18} color={primaryColor} />
            <Text className="text-xs font-bold text-foreground">Charts</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/(tabs)/search', params: { q: 'New Music Releases' } })}
            className="flex-1 flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-3.5 active:bg-surface-elevated"
          >
            <Flame size={18} color={primaryColor} />
            <Text className="text-xs font-bold text-foreground">New Releases</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/(tabs)/search', params: { q: 'Lo-fi Chill Beats' } })}
            className="flex-1 flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-3.5 active:bg-surface-elevated"
          >
            <Sparkles size={18} color={primaryColor} />
            <Text className="text-xs font-bold text-foreground">Chill</Text>
          </Pressable>
        </View>
        {loading && data.sections.length === 0 ? (
          <View className="gap-4 px-4 pt-6">
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-40 w-full" />
          </View>
        ) : null}
        {error && data.sections.length === 0 && data.moods.length === 0 ? (
          <ErrorRetryCard
            title="Unable to load Explore"
            message={error}
            onRetry={reloadExplore}
          />
        ) : null}
        {data.moods.length > 0 ? (
          <View>
            <SectionHeader title="Moods & Genres" subtitle="Pick your vibe" />
            <View className="flex-row flex-wrap gap-2 px-4">
              {data.moods.slice(0, 16).map((mood, idx) => (
                <Pressable
                  key={`${mood.title}-${idx}`}
                  onPress={() => {
                    if (mood.browseId) {
                      router.push({
                        pathname: '/mood',
                        params: {
                          browseId: mood.browseId,
                          params: mood.params ?? '',
                          title: mood.title,
                        },
                      });
                    } else {
                      router.push({
                        pathname: '/(tabs)/search',
                        params: { q: mood.title },
                      });
                    }
                  }}
                  className={`flex-row items-center gap-2 rounded-2xl border px-3.5 py-2.5 active:opacity-80 ${
                    MOOD_ACCENTS[idx % MOOD_ACCENTS.length]
                  }`}
                >
                  <Music size={13} color={primaryColor} />
                  <Text className="text-xs font-bold text-foreground">{mood.title}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {data.sections.map((section) => {
          const tracks = section.items
            .map((i) => i.track)
            .filter((t): t is Track => Boolean(t));
          if (section.layout === 'tracks' && tracks.length > 0) {
            return (
              <View key={section.id}>
                <SectionHeader
                  title={section.title}
                  actionLabel="Play all"
                  onActionPress={() => void playCollection(tracks)}
                />
                <View className="px-2">
                  {tracks.slice(0, 6).map((track, idx) => (
                    <TrackRow
                      key={track.videoId}
                      track={track}
                      index={idx}
                      showIndex
                      onPress={() => void playTrack(track, tracks, idx)}
                      onMorePress={setSheetTrack}
                    />
                  ))}
                </View>
              </View>
            );
          }
          return (
            <View key={section.id}>
              <SectionHeader title={section.title} />
              <FlatList
                horizontal
                data={section.items}
                keyExtractor={(item, idx) => `${section.id}-${item.id}-${idx}`}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3.5 px-4"
                renderItem={({ item }) => (
                  <MediaCard
                    item={item}
                    onPress={() => openMediaCard(item, tracks)}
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
