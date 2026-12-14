import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Play, Radio } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from "react-native";
import { MediaSectionCarousel } from "@/components/media/media-section-carousel";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import {
  ErrorRetryCard,
  ExpoImage,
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
  const { data: artist, isPending, error, refetch } = useQuery(
    artistQueryOptions(artistId),
  );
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
      {isPending && !artist ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
        </View>
      ) : error && !artist ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard
            title="Artist unavailable"
            message={error.message || "Artist unavailable."}
            onRetry={() => void refetch()}
          />
        </View>
      ) : artist ? (
        <FlashList
          data={artist.topTracks}
          keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
          contentContainerStyle={{ paddingBottom: 48 }}
          ListHeaderComponent={
            <View className="items-center px-6 pb-4 pt-2">
              <ExpoImage
                source={{ uri: artist.artworkUrl }}
                className="h-44 w-44 rounded-full border-2 border-primary/40 bg-surface-elevated"
                contentFit="cover"
              />
              {artist.subscribers ? (
                <Text className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  {artist.subscribers}
                </Text>
              ) : null}
              {artist.topTracks.length > 0 ? (
                <View className="mt-4 flex-row gap-3">
                  <Pressable
                    onPress={() => void playCollection(artist.topTracks, false)}
                    accessibilityRole="button"
                    accessibilityLabel={`Play top songs by ${artist.name}`}
                    className="min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
                  >
                    <Play size={16} color={primaryForeground} fill={primaryForeground} />
                    <Text className="text-xs font-bold text-primary-foreground">
                      Top Songs
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      void startRadioFromTrack(artist.topTracks[0])
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${artist.name} radio`}
                    className="min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
                  >
                    <Radio size={16} color={primary} />
                    <Text className="text-xs font-bold text-foreground">
                      Radio
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {artist.topTracks.length > 0 ? (
                <View className="mt-3 w-full">
                  <SectionHeader title="Popular Songs" />
                </View>
              ) : null}
            </View>
          }
          ListFooterComponent={
            <View>
              {artist.sections.map((section) => (
                <MediaSectionCarousel key={section.id} section={section} />
              ))}
            </View>
          }
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              index={index}
              showIndex
              className="mx-2"
              onPress={() => void playTrack(item, artist.topTracks, index)}
              onMorePress={setSheetTrack}
            />
          )}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-muted">Artist unavailable.</Text>
        </View>
      )}
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </ScreenShell>
  );
}
