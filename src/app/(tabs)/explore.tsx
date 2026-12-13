import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { Flame, Music, Sparkles, TrendingUp } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import {
  ErrorRetryCard,
  SafeArea,
  ScreenTitle,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { openMediaCard } from "@/lib/navigation";
import { useThemeColor } from "@/lib/use-theme-color";
import { fetchExplore } from "@/services/ytmusic/api";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { ExploreData, Track } from "@/types/music";
const SHORTCUTS = [
  {
    key: "charts",
    label: "Charts",
    query: "Top Global Songs",
    Icon: TrendingUp,
  },
  {
    key: "new",
    label: "New Releases",
    query: "New Music Releases",
    Icon: Flame,
  },
  { key: "chill", label: "Chill", query: "Lo-fi Chill Beats", Icon: Sparkles },
] as const;
const MOOD_ACCENTS = [
  "border-mood-1-border bg-mood-1",
  "border-mood-2-border bg-mood-2",
  "border-mood-3-border bg-mood-3",
  "border-mood-4-border bg-mood-4",
  "border-mood-5-border bg-mood-5",
  "border-mood-6-border bg-mood-6",
];
export default function ExploreScreen() {
  const [data, setData] = useState<ExploreData>({ sections: [], moods: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const reloadExplore = useCallback(() => {
    setRefreshing(true);
    setError(null);
    setRefreshTick((n) => n + 1);
  }, []);
  useEffect(() => {
    let active = true;
    void fetchExplore()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load Explore.",
        );
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <FlashList
        data={data.sections}
        keyExtractor={(section) => section.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={reloadExplore}
            colorsClassName="accent-primary"
          />
        }
        ListHeaderComponent={
          <View>
            <ScreenTitle eyebrow="Discover" title="Explore Moments" />
            <View className="flex-row gap-2.5 px-4 pt-3">
              {SHORTCUTS.map(({ key, label, query, Icon }) => (
                <Pressable
                  key={key}
                  onPress={() =>
                    router.navigate({
                      pathname: "/(tabs)/search",
                      params: { q: query },
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${label}`}
                  className="min-h-20 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-surface px-2 py-3 active:bg-surface-elevated"
                >
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-moment-soft">
                    <Icon size={18} color={primaryColor} />
                  </View>
                  <Text
                    numberOfLines={1}
                    className="text-[11px] font-bold text-foreground"
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {loading && data.sections.length === 0 ? (
              <View className="gap-4 px-4 pt-6">
                <SkeletonBlock className="h-24 w-full" />
                <SkeletonBlock className="h-40 w-full" />
              </View>
            ) : null}
            {error && data.sections.length === 0 && data.moods.length === 0 ? (
              <ErrorRetryCard
                title="Unable to load Explore"
                message={error}
                onRetry={reloadExplore}
              />
            ) : null}
            {data.moods.length > 0 ? (
              <View>
                <SectionHeader
                  title="Moods & Genres"
                  subtitle="Pick your vibe"
                />
                <View className="flex-row flex-wrap gap-2 px-4">
                  {data.moods.slice(0, 16).map((mood, idx) => (
                    <Pressable
                      key={`${mood.title}-${idx}`}
                      onPress={() => {
                        if (mood.browseId) {
                          router.push({
                            pathname: "/mood",
                            params: {
                              browseId: mood.browseId,
                              params: mood.params ?? "",
                              title: mood.title,
                            },
                          });
                        } else {
                          router.navigate({
                            pathname: "/(tabs)/search",
                            params: { q: mood.title },
                          });
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Browse ${mood.title}`}
                      className={`min-h-11 flex-row items-center gap-2 rounded-2xl border px-3.5 py-2.5 active:opacity-80 ${
                        MOOD_ACCENTS[idx % MOOD_ACCENTS.length]
                      }`}
                    >
                      <Music size={13} color={primaryColor} />
                      <Text className="text-xs font-bold text-foreground">
                        {mood.title}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: section }) => {
          const tracks = section.items
            .map((i) => i.track)
            .filter((t): t is Track => Boolean(t));
          if (section.layout === "tracks" && tracks.length > 0) {
            return (
              <View>
                <SectionHeader
                  title={section.title}
                  actionLabel="Play all"
                  onActionPress={() => void playCollection(tracks)}
                />
                <View className="px-2">
                  {tracks.slice(0, 6).map((track, idx) => (
                    <TrackRow
                      key={track.videoId}
                      track={track}
                      index={idx}
                      showIndex
                      onPress={() => void playTrack(track, tracks, idx)}
                      onMorePress={setSheetTrack}
                    />
                  ))}
                </View>
              </View>
            );
          }
          return (
            <View>
              <SectionHeader title={section.title} />
              <FlatList
                horizontal
                data={section.items}
                keyExtractor={(item, idx) => `${section.id}-${item.id}-${idx}`}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3.5 px-4"
                renderItem={({ item }) => (
                  <MediaCard
                    item={item}
                    onPress={() => openMediaCard(item, tracks)}
                  />
                )}
              />
            </View>
          );
        }}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
