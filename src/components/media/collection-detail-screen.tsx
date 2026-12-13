import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams } from "expo-router";
import { Play, Shuffle } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { DetailScaffold } from "@/components/ui/detail-scaffold";
import { ErrorRetryCard, ExpoImage } from "@/components/ui/primitives";
import { useThemeColor } from "@/lib/use-theme-color";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { Track } from "@/types/music";
type CollectionData = {
  title: string;
  subtitle: string;
  artworkUrl: string;
  tracks: Track[];
};
export function CollectionDetailScreen({
  fallbackTitle,
  playLabel,
  unavailableText,
  showIndex = false,
  fetcher,
}: {
  fallbackTitle: string;
  playLabel: string;
  unavailableText: string;
  showIndex?: boolean;
  fetcher: (id: string) => Promise<CollectionData>;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<CollectionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  const requestKey = id ? `${id}:${retryTick}` : null;
  const loading = Boolean(requestKey) && loadedKey !== requestKey;
  const reload = useCallback(() => {
    setError(null);
    setRetryTick((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!id || !requestKey) return;
    let active = true;
    void fetcher(id)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : unavailableText);
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [id, requestKey, fetcher, unavailableText]);
  return (
    <DetailScaffold title={data?.title ?? fallbackTitle}>
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : error && !data ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard
            title={unavailableText}
            message={error}
            onRetry={reload}
          />
        </View>
      ) : data ? (
        <FlashList
          data={data.tracks}
          keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
          contentContainerStyle={{ paddingBottom: 48 }}
          ListHeaderComponent={
            <View className="items-center px-6 pb-5 pt-2">
              <ExpoImage
                source={{ uri: data.artworkUrl }}
                className="h-52 w-52 rounded-3xl bg-surface-elevated shadow-xl"
                contentFit="cover"
              />
              {data.subtitle ? (
                <Text className="mt-4 text-center text-xs font-semibold uppercase tracking-wider text-muted">
                  {data.subtitle}
                </Text>
              ) : null}
              <View className="mt-5 flex-row gap-3">
                <Pressable
                  onPress={() => void playCollection(data.tracks, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`${playLabel} ${data.title}`}
                  className="min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
                >
                  <Play size={16} color={primaryFg} fill={primaryFg} />
                  <Text className="text-xs font-bold text-primary-foreground">
                    {playLabel}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void playCollection(data.tracks, true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Shuffle ${data.title}`}
                  className="min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
                >
                  <Shuffle size={16} color={fgColor} />
                  <Text className="text-xs font-bold text-foreground">
                    Shuffle
                  </Text>
                </Pressable>
              </View>
            </View>
          }
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              index={index}
              showIndex={showIndex}
              className="mx-2"
              onPress={() => void playTrack(item, data.tracks, index)}
              onMorePress={setSheetTrack}
            />
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-muted">{unavailableText}</Text>
        </View>
      )}
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </DetailScaffold>
  );
}
