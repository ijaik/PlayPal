import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Play, Radio, UserCheck, UserPlus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { ArtworkThumb } from "@/components/media/artwork-thumb";
import { MediaRail } from "@/components/media/media-section-carousel";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  AsyncContentState,
  InlineRetryBanner,
  SectionHeader,
} from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { cn } from "@/lib/cn";
import { artistQueryOptions } from "@/services/ytmusic/queries";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { HomeSection, Track } from "@/types/music";
type ArtistListRow =
  | { kind: "track"; id: string; track: Track; index: number }
  | { kind: "section"; id: string; section: HomeSection };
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
  const isFollowing = useLibraryStore((s) =>
    artistId ? s.followedArtistIds.has(artistId) : false,
  );
  const toggleFollowArtist = useLibraryStore((s) => s.toggleFollowArtist);
  const showToast = useUiStore((s) => s.showToast);
  const { primary, primaryForeground, foreground, secondary } =
    useThemeTokens();
  const handleToggleFollow = () => {
    if (!artist || !artistId) return;
    void toggleFollowArtist({
      artistId,
      name: artist.name,
      subtitle: artist.subscribers ?? "",
      artworkUrl: artist.artworkUrl,
    })
      .then((followed) =>
        showToast({
          message: followed
            ? `Following ${artist.name}`
            : `Unfollowed ${artist.name}`,
          tone: "neutral",
        }),
      )
      .catch(() =>
        showToast({
          message: "Unable to update followed artists right now.",
          tone: "error",
        }),
      );
  };
  const screenOptions = useMemo(
    () => ({ title: artist?.name ?? "Artist" }),
    [artist?.name],
  );
  const artistRows = useMemo<ArtistListRow[]>(() => {
    if (!artist) return [];
    return [
      ...artist.topTracks.map((track, index) => ({
        kind: "track" as const,
        id: `track-${track.videoId}-${index}`,
        track,
        index,
      })),
      ...artist.sections.map((section) => ({
        kind: "section" as const,
        id: `section-${section.id}`,
        section,
      })),
    ];
  }, [artist]);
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
          data={artistRows}
          getItemType={(row) => row.kind}
          keyExtractor={(row) => row.id}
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
              <ArtworkThumb
                uri={artist.artworkUrl}
                recyclingKey={artist.artistId}
                fallbackColor={secondary}
                fallbackSize={48}
                className="h-44 w-44 rounded-full border border-border-strong bg-surface-elevated"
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
              <View className="mt-4 flex-row flex-wrap items-center justify-center gap-3">
                {artist.topTracks.length > 0 ? (
                  <>
                    <PressableScale
                      onPress={() =>
                        void playCollection(artist.topTracks, false)
                      }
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
                  </>
                ) : null}
                <PressableScale
                  onPress={handleToggleFollow}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isFollowing
                      ? `Unfollow ${artist.name}`
                      : `Follow ${artist.name}`
                  }
                  accessibilityState={{ selected: isFollowing }}
                  containerClassName={cn(
                    "min-h-12 flex-row items-center gap-2 rounded-full border px-5 py-3",
                    isFollowing
                      ? "border-border-strong bg-moment-soft"
                      : "border-border bg-surface",
                  )}
                >
                  {isFollowing ? (
                    <UserCheck size={16} color={primary} />
                  ) : (
                    <UserPlus size={16} color={foreground} />
                  )}
                  <Text className="text-xs font-bold text-foreground">
                    {isFollowing ? "Following" : "Follow"}
                  </Text>
                </PressableScale>
              </View>
              {artist.topTracks.length > 0 ? (
                <View className="mt-2 w-full">
                  <SectionHeader title="Popular Songs" />
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <Text className="px-6 py-10 text-center text-sm font-medium text-muted">
              No songs available for this artist yet.
            </Text>
          }
          renderItem={({ item }) => (
            <View className="w-full max-w-5xl self-center">
              {item.kind === "track" ? (
                <TrackRow
                  track={item.track}
                  index={item.index}
                  showIndex
                  className="mx-2"
                  onPress={() =>
                    void playTrack(item.track, artist.topTracks, item.index)
                  }
                  onMorePress={setSheetTrack}
                />
              ) : (
                <MediaRail
                  title={item.section.title}
                  items={item.section.items}
                  subtitle={item.section.strapline}
                />
              )}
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
