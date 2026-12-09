import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ListMusic, Play, Shuffle } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { SafeArea } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { getLocalPlaylistTracks } from '@/services/storage/database';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { Track } from '@/types/music';

export default function LocalPlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number(id);
  const playlist = useLibraryStore((s) => s.localPlaylists.find((p) => p.id === playlistId));
  const [tracks, setTracks] = useState<Track[]>([]);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);

  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');

  useEffect(() => {
    if (!Number.isFinite(playlistId)) return;
    void getLocalPlaylistTracks(playlistId).then(setTracks);
  }, [playlistId, playlist?.trackCount]);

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
          {playlist?.name ?? 'Local Playlist'}
        </Text>
      </View>

      <ScrollView contentContainerClassName="pb-12">
        <View className="px-4 pb-4 pt-2">
          <Text className="text-2xl font-extrabold text-foreground">
            {playlist?.name ?? 'Playlist'}
          </Text>
          <Text className="mt-1 text-xs text-muted">{tracks.length} songs saved on device</Text>

          {tracks.length > 0 ? (
            <View className="mt-4 flex-row gap-3">
              <Pressable
                onPress={() => void playCollection(tracks, false)}
                className="flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
              >
                <Play size={16} color="#0B0B0F" fill="#0B0B0F" />
                <Text className="text-xs font-bold text-primary-foreground">Play all</Text>
              </Pressable>
              <Pressable
                onPress={() => void playCollection(tracks, true)}
                className="flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
              >
                <Shuffle size={16} color={fgColor} />
                <Text className="text-xs font-bold text-foreground">Shuffle</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {tracks.length === 0 ? (
          <View className="items-center px-6 py-16">
            <ListMusic size={34} color={mutedColor} />
            <Text className="mt-3 text-base font-bold text-foreground">Playlist is empty</Text>
            <Text className="mt-1 text-center text-xs text-muted">
              Use the menu on any song to add it to this playlist.
            </Text>
          </View>
        ) : (
          <View className="px-2">
            {tracks.map((track, idx) => (
              <TrackRow
                key={`${track.videoId}-${idx}`}
                track={track}
                onPress={() => void playTrack(track, tracks, idx)}
                onMorePress={setSheetTrack}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
