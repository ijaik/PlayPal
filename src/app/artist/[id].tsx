import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Play, Radio } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';

import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { ExpoImage, SafeArea, SectionHeader } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchArtist } from '@/services/ytmusic/api';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { ArtistDetails, MediaCardItem, Track } from '@/types/music';

export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [artist, setArtist] = useState<ArtistDetails | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);

  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const loading = Boolean(id) && loadedId !== id;

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchArtist(id)
      .then((res) => {
        if (active) setArtist(res);
      })
      .finally(() => {
        if (active) setLoadedId(id);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleCardPress = (item: MediaCardItem) => {
    if (item.kind === 'album' && item.browseId) {
      router.push({ pathname: '/album/[id]', params: { id: item.browseId } });
    } else if (item.kind === 'playlist' && (item.playlistId || item.browseId)) {
      router.push({
        pathname: '/playlist/[id]',
        params: { id: item.playlistId ?? item.browseId ?? item.id },
      });
    } else if (item.kind === 'artist' && item.browseId) {
      router.push({ pathname: '/artist/[id]', params: { id: item.browseId } });
    }
  };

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
          {artist?.name ?? 'Artist'}
        </Text>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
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
                  <Play size={16} color="#0B0B0F" fill="#0B0B0F" />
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
                  <MediaCard item={item} onPress={() => handleCardPress(item)} />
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
