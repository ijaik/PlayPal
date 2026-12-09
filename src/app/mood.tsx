import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, View } from 'react-native';
import { MediaCard } from '@/components/media/media-card';
import { ErrorRetryCard, SafeArea, ScreenHeader, SectionHeader } from '@/components/ui/primitives';
import { openMediaCard } from '@/lib/navigation';
import { fetchMoodPlaylistOrBrowse } from '@/services/ytmusic/api';
import type { HomeSection } from '@/types/music';
export default function MoodScreen() {
  const { browseId, params, title } = useLocalSearchParams<{
    browseId: string;
    params?: string;
    title?: string;
  }>();
  const [headerTitle, setHeaderTitle] = useState(title || 'Mood & Genre');
  const [sections, setSections] = useState<HomeSection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const currentKey = browseId ? `${browseId}:${params ?? ''}:${retryTick}` : null;
  const loading = Boolean(currentKey) && loadedKey !== currentKey;
  const reload = useCallback(() => {
    setError(null);
    setRetryTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!browseId || !currentKey) return;
    let active = true;
    void fetchMoodPlaylistOrBrowse(browseId, params || undefined)
      .then((res) => {
        if (!active) return;
        setHeaderTitle(res.title || title || 'Mood & Genre');
        setSections(res.sections);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load mood section.');
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });
    return () => {
      active = false;
    };
  }, [browseId, params, title, currentKey]);
  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <ScreenHeader title={headerTitle} />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : error && sections.length === 0 ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard title="Unable to load mood mix" message={error} onRetry={reload} />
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
                  <MediaCard item={item} onPress={() => openMediaCard(item)} />
                )}
              />
            </View>
          ))}
        </ScrollView>
      )}
    </SafeArea>
  );
}
