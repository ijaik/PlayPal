import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Play, Shuffle } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { ExpoImage, SafeArea } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchPlaylist } from '@/services/ytmusic/api';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { PlaylistDetails, Track } from '@/types/music';

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [playlist, setPlaylist] = useState<PlaylistDetails | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const loading = Boolean(id) && loadedId !== id;

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchPlaylist(id)
      .then((res) => {
        if (active) setPlaylist(res);
      })
      .finally(() => {
        if (active) setLoadedId(id);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <View className="flex-row items-center gap-3 px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          className="h-10 w-10 items-center justify-center rounded-full bg-surface-elevated"
        >
          <ArrowLeft size={20} color={fgColor} />
        </Pressable>
        <Text numberOfLines={1} className="flex-1 text-base font-bold text-foreground">
          {playlist?.title ?? 'Playlist'}
        </Text>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : playlist ? (
        <ScrollView contentContainerClassName="pb-12">
          <View className="items-center px-6 pb-5 pt-2">
            <ExpoImage
              source={{ uri: playlist.artworkUrl }}
              className="h-52 w-52 rounded-3xl border border-border bg-surface-elevated shadow-xl"
              contentFit="cover"
            />
            <Text className="mt-4 text-center text-2xl font-extrabold text-foreground">
              {playlist.title}
            </Text>
            {playlist.subtitle ? (
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                {playlist.subtitle}
              </Text>
            ) : null}

            <View className="mt-5 flex-row gap-3">
              <Pressable
                onPress={() => void playCollection(playlist.tracks, false)}
                className="flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
              >
                <Play size={16} color="#0B0B0F" fill="#0B0B0F" />
                <Text className="text-xs font-bold text-primary-foreground">Play all</Text>
              </Pressable>
              <Pressable
                onPress={() => void playCollection(playlist.tracks, true)}
                className="flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
              >
                <Shuffle size={16} color={fgColor} />
                <Text className="text-xs font-bold text-foreground">Shuffle</Text>
              </Pressable>
            </View>
          </View>

          <View className="px-2">
            {playlist.tracks.map((track, idx) => (
              <TrackRow
                key={`${track.videoId}-${idx}`}
                track={track}
                onPress={() => void playTrack(track, playlist.tracks, idx)}
                onMorePress={setSheetTrack}
              />
            ))}
          </View>
        </ScrollView>
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-muted">Playlist unavailable.</Text>
        </View>
      )}

      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
