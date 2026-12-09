import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';

import { MediaCard } from '@/components/media/media-card';
import { SafeArea, SectionHeader } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchMoodPlaylistOrBrowse } from '@/services/ytmusic/api';
import type { HomeSection, MediaCardItem } from '@/types/music';

export default function MoodScreen() {
  const { browseId, params, title } = useLocalSearchParams<{
    browseId: string;
    params?: string;
    title?: string;
  }>();

  const [headerTitle, setHeaderTitle] = useState(title || 'Mood & Genre');
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const currentKey = browseId ? `${browseId}:${params ?? ''}` : null;
  const loading = Boolean(currentKey) && loadedKey !== currentKey;

  useEffect(() => {
    if (!browseId || !currentKey) return;
    let active = true;
    void fetchMoodPlaylistOrBrowse(browseId, params || undefined)
      .then((res) => {
        if (!active) return;
        setHeaderTitle(res.title || title || 'Mood & Genre');
        setSections(res.sections);
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });
    return () => {
      active = false;
    };
  }, [browseId, params, title, currentKey]);

  const handleCardPress = (item: MediaCardItem) => {
    if (item.playlistId || item.browseId) {
      router.push({
        pathname: '/playlist/[id]',
        params: { id: item.playlistId ?? item.browseId ?? item.id },
      });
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
          {headerTitle}
        </Text>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : (
        <ScrollView contentContainerClassName="pb-12">
          {sections.map((section) => (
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
      )}
    </SafeArea>
  );
}
