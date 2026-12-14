import { FlashList } from "@shopify/flash-list";
import { useQuery, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { CollectionActionsBar } from "@/components/ui/collection-actions-bar";
import { ErrorRetryCard, ExpoImage } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { usePlayerStore } from "@/stores/use-player-store";
import type { Track } from "@/types/music";
export type CollectionDetailData = {
  title: string;
  subtitle: string;
  artworkUrl: string;
  tracks: Track[];
};
export function CollectionDetailScreen<
  T extends CollectionDetailData,
  TQueryKey extends QueryKey = QueryKey,
>({
  queryOptions,
  fallbackTitle,
  playLabel,
  unavailableText,
  showIndex = false,
}: {
  queryOptions: UseQueryOptions<T, Error, T, TQueryKey>;
  fallbackTitle: string;
  playLabel: string;
  unavailableText: string;
  showIndex?: boolean;
}) {
  const { data, isPending, error, refetch } = useQuery(queryOptions);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const title = data?.title ?? fallbackTitle;
  const screenOptions = useMemo(() => ({ title }), [title]);
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {isPending && !data ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : error && !data ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard
            title={unavailableText}
            message={error.message || unavailableText}
            onRetry={() => void refetch()}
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
              <CollectionActionsBar
                className="mt-5"
                playLabel={playLabel}
                playAccessibilityLabel={`${playLabel} ${data.title}`}
                shuffleAccessibilityLabel={`Shuffle ${data.title}`}
                onPlay={() => void playCollection(data.tracks, false)}
                onShuffle={() => void playCollection(data.tracks, true)}
              />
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
    </ScreenShell>
  );
}
