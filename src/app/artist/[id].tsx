import { useLocalSearchParams } from 'expo-router';
import { Play, Radio } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import {
  ErrorRetryCard,
  ExpoImage,
  SafeArea,
  ScreenHeader,
  SectionHeader,
} from '@/components/ui/primitives';
import { openMediaCard } from '@/lib/navigation';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchArtist } from '@/services/ytmusic/api';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { ArtistDetails, Track } from '@/types/music';
export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [artist, setArtist] = useState<ArtistDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  const requestKey = id ? `${id}:${retryTick}` : null;
  const loading = Boolean(requestKey) && loadedKey !== requestKey;
  const reload = useCallback(() => {
    setError(null);
    setRetryTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!id || !requestKey) return;
    let active = true;
    void fetchArtist(id)
      .then((res) => {
        if (!active) return;
        setArtist(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Artist unavailable.');
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [id, requestKey]);
  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <ScreenHeader title={artist?.name ?? 'Artist'} />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : error && !artist ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard title="Artist unavailable" message={error} onRetry={reload} />
        </View>
      ) : artist ? (
        <ScrollView contentContainerClassName="pb-12">
          <View className="items-center px-6 pb-4 pt-2">
            <ExpoImage
              source={{ uri: artist.artworkUrl }}
              className="h-44 w-44 rounded-full border-2 border-primary/50 bg-surface-elevated"
              contentFit="cover"
            />
            <Text className="mt-4 text-center text-2xl font-extrabold text-foreground">
              {artist.name}
            </Text>
            {artist.subscribers ? (
              <Text className="mt-1 text-xs font-medium text-muted">
                {artist.subscribers}
              </Text>
            ) : null}
            {artist.topTracks.length > 0 ? (
              <View className="mt-4 flex-row gap-3">
                <Pressable
                  onPress={() => void playCollection(artist.topTracks, false)}
                  className="flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
                >
                  <Play size={16} color={primaryFg} fill={primaryFg} />
                  <Text className="text-xs font-bold text-primary-foreground">Top Songs</Text>
                </Pressable>
                <Pressable
                  onPress={() => void startRadioFromTrack(artist.topTracks[0])}
                  className="flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
                >
                  <Radio size={16} color={primaryColor} />
                  <Text className="text-xs font-bold text-foreground">Radio</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
          {artist.topTracks.length > 0 ? (
            <View className="px-2">
              <SectionHeader title="Popular Songs" />
              {artist.topTracks.map((track, idx) => (
                <TrackRow
                  key={`${track.videoId}-${idx}`}
                  track={track}
                  index={idx}
                  showIndex
                  onPress={() => void playTrack(track, artist.topTracks, idx)}
                  onMorePress={setSheetTrack}
                />
              ))}
            </View>
          ) : null}
          {artist.sections.map((section) => (
            <View key={section.id}>
              <SectionHeader title={section.title} />
              <FlatList
                horizontal
                data={section.items}
                keyExtractor={(item, idx) => `${section.id}-${item.id}-${idx}`}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3.5 px-4"
                renderItem={({ item }) => (
                  <MediaCard item={item} onPress={() => openMediaCard(item)} />
                )}
              />
            </View>
          ))}
        </ScrollView>
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-muted">Artist unavailable.</Text>
        </View>
      )}
      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
