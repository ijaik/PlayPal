import { FlashList } from "@shopify/flash-list";
import {
  useQuery,
  type QueryKey,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { Stack } from "expo-router";
import { Bookmark, BookmarkCheck, Play, Shuffle } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { ArtworkThumb } from "@/components/media/artwork-thumb";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  AsyncContentState,
  InlineRetryBanner,
} from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { cn } from "@/lib/cn";
import { formatTrackCount } from "@/lib/format";
import { stripPlaylistPrefix } from "@/services/ytmusic/mappers";
import {
  savedCollectionKey,
  useLibraryStore,
} from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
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
  collectionKind,
  collectionId,
  fallbackTitle,
  playLabel,
  unavailableText,
  showIndex = false,
}: {
  queryOptions: UseQueryOptions<T, Error, T, TQueryKey>;
  collectionKind?: "album" | "playlist";
  collectionId?: string;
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
  const normalizedId =
    collectionKind === "playlist" && collectionId
      ? stripPlaylistPrefix(collectionId)
      : (collectionId ?? "");
  const isSaved = useLibraryStore((s) =>
    collectionKind && normalizedId
      ? s.savedCollectionKeys.has(
          savedCollectionKey(collectionKind, normalizedId),
        )
      : false,
  );
  const toggleSaveCollection = useLibraryStore((s) => s.toggleSaveCollection);
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  const title = data?.title ?? fallbackTitle;
  const screenOptions = useMemo(() => ({ title }), [title]);
  const handleToggleSave = () => {
    if (!collectionKind || !normalizedId || !data) return;
    void toggleSaveCollection({
      id: normalizedId,
      kind: collectionKind,
      title: data.title,
      subtitle: data.subtitle,
      artworkUrl: data.artworkUrl,
    })
      .then((saved) =>
        showToast({
          message: saved ? "Saved to Library" : "Removed from Library",
          tone: "neutral",
        }),
      )
      .catch(() =>
        showToast({
          message: "Unable to update Library right now.",
          tone: "error",
        }),
      );
  };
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
              <ArtworkThumb
                uri={data.artworkUrl}
                recyclingKey={normalizedId || data.title}
                fallbackColor={tokens.secondary}
                fallbackSize={56}
                className="h-56 w-56 rounded-3xl border border-border bg-surface-elevated"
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
              <View className="mt-5 flex-row flex-wrap items-center justify-center gap-3">
                <PressableScale
                  disabled={data.tracks.length === 0}
                  onPress={() => void playCollection(data.tracks, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`${playLabel} ${data.title}`}
                  accessibilityState={{ disabled: data.tracks.length === 0 }}
                  containerClassName={cn(
                    "min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3",
                    data.tracks.length === 0 && "opacity-40",
                  )}
                >
                  <Play
                    size={16}
                    color={tokens.primaryForeground}
                    fill={tokens.primaryForeground}
                  />
                  <Text className="text-xs font-bold text-primary-foreground">
                    {playLabel}
                  </Text>
                </PressableScale>
                <PressableScale
                  disabled={data.tracks.length === 0}
                  onPress={() => void playCollection(data.tracks, true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Shuffle ${data.title}`}
                  accessibilityState={{ disabled: data.tracks.length === 0 }}
                  containerClassName={cn(
                    "min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3",
                    data.tracks.length === 0 && "opacity-40",
                  )}
                >
                  <Shuffle size={16} color={tokens.foreground} />
                  <Text className="text-xs font-bold text-foreground">
                    Shuffle
                  </Text>
                </PressableScale>
                {collectionKind && normalizedId ? (
                  <PressableScale
                    onPress={handleToggleSave}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isSaved
                        ? `Remove ${data.title} from Library`
                        : `Save ${data.title} to Library`
                    }
                    accessibilityState={{ selected: isSaved }}
                    containerClassName={cn(
                      "min-h-12 flex-row items-center gap-2 rounded-full border px-5 py-3",
                      isSaved
                        ? "border-border-strong bg-moment-soft"
                        : "border-border bg-surface",
                    )}
                  >
                    {isSaved ? (
                      <BookmarkCheck size={16} color={tokens.primary} />
                    ) : (
                      <Bookmark size={16} color={tokens.foreground} />
                    )}
                    <Text className="text-xs font-bold text-foreground">
                      {isSaved ? "Saved" : "Save"}
                    </Text>
                  </PressableScale>
                ) : null}
              </View>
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
