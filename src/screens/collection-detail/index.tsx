import { FlashList } from "@shopify/flash-list";
import {
  useQuery,
  type QueryKey,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { CollectionActionsBar } from "@/components/ui/collection-actions-bar";
import {
  AsyncContentState,
  ExpoImage,
  InlineRetryBanner,
} from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { formatTrackCount } from "@/lib/format";
import { usePlayerStore } from "@/stores/use-player-store";
import type { Track } from "@/types/music";
type CollectionDetailData = {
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
  const { data, isLoading, fetchStatus, error, refetch } =
    useQuery(queryOptions);
  const isPausedOffline = fetchStatus === "paused" && !data;
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const title = data?.title ?? fallbackTitle;
  const screenOptions = useMemo(() => ({ title }), [title]);
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {!data && (isLoading || isPausedOffline || error) ? (
        <AsyncContentState
          loading={isLoading}
          paused={isPausedOffline}
          error={error ?? null}
          title={unavailableText}
          onRetry={() => void refetch()}
        />
      ) : data ? (
        <FlashList
          data={data.tracks}
          keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
          contentContainerStyle={{ paddingBottom: 48 }}
          ListHeaderComponent={
            <View className="w-full max-w-5xl items-center self-center px-6 pb-5 pt-4">
              {error ? (
                <View className="mb-3 w-full">
                  <InlineRetryBanner
                    message="Could not refresh tracks. Showing saved list."
                    onRetry={() => void refetch()}
                  />
                </View>
              ) : null}
              <ExpoImage
                source={{ uri: data.artworkUrl }}
                className="h-56 w-56 rounded-3xl border border-border bg-surface-elevated"
                contentFit="cover"
              />
              <Text
                numberOfLines={2}
                className="mt-4 text-center text-heading font-extrabold tracking-tight text-foreground"
              >
                {data.title}
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                {[data.subtitle, formatTrackCount(data.tracks.length)]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <CollectionActionsBar
                className="mt-5"
                playLabel={playLabel}
                disabled={data.tracks.length === 0}
                playAccessibilityLabel={`${playLabel} ${data.title}`}
                shuffleAccessibilityLabel={`Shuffle ${data.title}`}
                onPlay={() => void playCollection(data.tracks, false)}
                onShuffle={() => void playCollection(data.tracks, true)}
              />
            </View>
          }
          ListEmptyComponent={
            <Text className="px-6 py-10 text-center text-sm font-medium text-muted">
              No songs in this collection.
            </Text>
          }
          renderItem={({ item, index }) => (
            <View className="w-full max-w-5xl self-center">
              <TrackRow
                track={item}
                index={index}
                showIndex={showIndex}
                className="mx-2"
                onPress={() => void playTrack(item, data.tracks, index)}
                onMorePress={setSheetTrack}
              />
            </View>
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm font-medium text-muted">
            {unavailableText}
          </Text>
        </View>
      )}
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </ScreenShell>
  );
}
