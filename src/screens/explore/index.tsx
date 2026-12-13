import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Flame, Music, Sparkles, TrendingUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import {
  ErrorRetryCard,
  SafeArea,
  ScreenTitle,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { exploreQueryOptions } from "@/services/ytmusic/queries";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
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
  {
    key: "chill",
    label: "Chill",
    query: "Lo-fi Chill Beats",
    Icon: Sparkles,
  },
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
  const { data, isPending, isRefetching, error, refetch } = useQuery(
    exploreQueryOptions(),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { primary } = useThemeTokens();
  const sections = data?.sections ?? [];
  const moods = data?.moods ?? [];
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <FlashList
        data={sections}
        keyExtractor={(section) => section.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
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
                    <Icon size={18} color={primary} />
                  </View>
                  <Text
                    numberOfLines={1}
                    className="text-caption font-bold text-foreground"
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {isPending && sections.length === 0 ? (
              <View className="gap-4 px-4 pt-6">
                <SkeletonBlock className="h-24 w-full" />
                <SkeletonBlock className="h-40 w-full" />
              </View>
            ) : null}
            {error && sections.length === 0 && moods.length === 0 ? (
              <ErrorRetryCard
                title="Unable to load Explore"
                message={error.message || "Unable to load Explore."}
                onRetry={() => void refetch()}
              />
            ) : null}
            {moods.length > 0 ? (
              <View>
                <SectionHeader
                  title="Moods & Genres"
                  subtitle="Pick your vibe"
                />
                <View className="flex-row flex-wrap gap-2 px-4">
                  {moods.slice(0, 16).map((mood, idx) => (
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
                      className={cn(
                        "min-h-11 flex-row items-center gap-2 rounded-2xl border px-3.5 py-2.5 active:opacity-80",
                        MOOD_ACCENTS[idx % MOOD_ACCENTS.length],
                      )}
                    >
                      <Music size={13} color={primary} />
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
        renderItem={({ item: section }) => (
          <HomeSectionView
            section={section}
            showIndex
            onMorePress={setSheetTrack}
          />
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
