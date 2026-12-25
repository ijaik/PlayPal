import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Play, Radio } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { MediaRail } from "@/components/media/media-section-carousel";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  AsyncContentState,
  ExpoImage,
  InlineRetryBanner,
  SectionHeader,
} from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { artistQueryOptions } from "@/services/ytmusic/queries";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const artistId = id ?? "";
  const {
    data: artist,
    isLoading,
    fetchStatus,
    error,
    refetch,
  } = useQuery(artistQueryOptions(artistId));
  const isPausedOffline = fetchStatus === "paused" && !artist;
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const { primary, primaryForeground } = useThemeTokens();
  const screenOptions = useMemo(
    () => ({ title: artist?.name ?? "Artist" }),
    [artist?.name],
  );
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {!artist && (isLoading || isPausedOffline || error) ? (
        <AsyncContentState
          loading={isLoading}
          paused={isPausedOffline}
          error={error ?? null}
          title="Artist unavailable"
          onRetry={() => void refetch()}
        />
      ) : artist ? (
        <FlashList
          data={artist.topTracks}
          keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
          contentContainerStyle={{ paddingBottom: 48 }}
          ListHeaderComponent={
            <View className="w-full max-w-5xl items-center self-center px-6 pb-3 pt-4">
              {error ? (
                <View className="mb-3 w-full">
                  <InlineRetryBanner
                    message="Could not refresh artist details."
                    onRetry={() => void refetch()}
                  />
                </View>
              ) : null}
              <ExpoImage
                source={{ uri: artist.artworkUrl }}
                className="h-44 w-44 rounded-full border border-border-strong bg-surface-elevated"
                contentFit="cover"
              />
              <Text
                numberOfLines={2}
                className="mt-4 text-center text-heading font-extrabold tracking-tight text-foreground"
              >
                {artist.name}
              </Text>
              {artist.subscribers ? (
                <Text className="mt-1 text-xs font-medium text-muted">
                  {artist.subscribers}
                </Text>
              ) : null}
              {artist.topTracks.length > 0 ? (
                <View className="mt-4 flex-row gap-3">
                  <PressableScale
                    onPress={() => void playCollection(artist.topTracks, false)}
                    accessibilityRole="button"
                    accessibilityLabel={`Play top songs by ${artist.name}`}
                    containerClassName="min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3"
                  >
                    <Play
                      size={16}
                      color={primaryForeground}
                      fill={primaryForeground}
                    />
                    <Text className="text-xs font-bold text-primary-foreground">
                      Top Songs
                    </Text>
                  </PressableScale>
                  <PressableScale
                    onPress={() =>
                      void startRadioFromTrack(artist.topTracks[0])
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${artist.name} radio`}
                    containerClassName="min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3"
                  >
                    <Radio size={16} color={primary} />
                    <Text className="text-xs font-bold text-foreground">
                      Radio
                    </Text>
                  </PressableScale>
                </View>
              ) : null}
              {artist.topTracks.length > 0 ? (
                <View className="mt-2 w-full">
                  <SectionHeader title="Popular Songs" />
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            artist.sections.length === 0 ? (
              <Text className="px-6 py-10 text-center text-sm font-medium text-muted">
                No songs available for this artist yet.
              </Text>
            ) : null
          }
          ListFooterComponent={
            <View className="w-full max-w-5xl self-center">
              {artist.sections.map((section) => (
                <MediaRail
                  key={section.id}
                  title={section.title}
                  items={section.items}
                  subtitle={section.strapline}
                />
              ))}
            </View>
          }
          renderItem={({ item, index }) => (
            <View className="w-full max-w-5xl self-center">
              <TrackRow
                track={item}
                index={index}
                showIndex
                className="mx-2"
                onPress={() => void playTrack(item, artist.topTracks, index)}
                onMorePress={setSheetTrack}
              />
            </View>
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm font-medium text-muted">
            Artist unavailable.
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
