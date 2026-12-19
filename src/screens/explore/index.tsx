import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Flame, TrendingUp } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import {
  ErrorRetryCard,
  SafeArea,
  ScreenTitle,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { exploreQueryOptions } from "@/services/ytmusic/queries";
import { useThemeTokens } from "@/theme/tokens";
import type { MoodGenreItem, Track } from "@/types/music";
const MOOD_ROWS = 3;
function openBrowsePage(
  browseId: string,
  title: string,
  params?: string,
): void {
  router.push({
    pathname: "/mood",
    params: {
      browseId,
      params: params ?? "",
      title,
    },
  });
}
function chunkIntoColumns<T>(items: readonly T[], rows: number): T[][] {
  const columns: T[][] = [];
  for (let i = 0; i < items.length; i += rows) {
    columns.push(items.slice(i, i + rows));
  }
  return columns;
}
export default function ExploreScreen() {
  const { data, isPending, isRefetching, error, refetch } = useQuery(
    exploreQueryOptions(),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { primary } = useThemeTokens();
  const sections = data?.sections ?? [];
  const moods = useMemo(() => data?.moods ?? [], [data?.moods]);
  const topButtons = useMemo(() => data?.topButtons ?? [], [data?.topButtons]);
  const shortcuts = useMemo(() => {
    const chartsBtn = topButtons.find(
      (b) => b.browseId === "FEmusic_charts" || /charts/i.test(b.title),
    );
    const newReleasesBtn = topButtons.find(
      (b) =>
        b.browseId === "FEmusic_new_releases" ||
        /new\s*releases/i.test(b.title),
    );
    return [
      {
        key: "charts",
        label: "Charts",
        browseId: chartsBtn?.browseId ?? "FEmusic_charts",
        params: chartsBtn?.params,
        Icon: TrendingUp,
      },
      {
        key: "new",
        label: "New Releases",
        browseId: newReleasesBtn?.browseId ?? "FEmusic_new_releases",
        params: newReleasesBtn?.params,
        Icon: Flame,
      },
    ];
  }, [moods, topButtons]);
  const moodColumns = useMemo<MoodGenreItem[][]>(
    () => chunkIntoColumns(moods, MOOD_ROWS),
    [moods],
  );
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
            progressBackgroundColorClassName="accent-surface-elevated"
          />
        }
        ListHeaderComponent={
          <View>
            <ScreenTitle eyebrow="Discover" title="Explore Moments" />
            <View className="flex-row gap-2.5 px-4 pt-3">
              {shortcuts.map(({ key, label, browseId, params, Icon }) => (
                <Pressable
                  key={key}
                  onPress={() => openBrowsePage(browseId, label, params)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${label}`}
                  className="min-h-20 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface px-2 py-3 active:bg-surface-elevated"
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
            {moodColumns.length > 0 ? (
              <View>
                <SectionHeader
                  title="Moods & Genres"
                  subtitle="Pick your vibe"
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="gap-2.5 px-4 pb-1"
                >
                  {moodColumns.map((column, colIdx) => (
                    <View key={`mood-col-${colIdx}`} className="w-40 gap-2">
                      {column.map((mood, rowIdx) => (
                        <Pressable
                          key={`${mood.title}-${colIdx}-${rowIdx}`}
                          onPress={() => {
                            if (mood.browseId) {
                              openBrowsePage(
                                mood.browseId,
                                mood.title,
                                mood.params,
                              );
                            } else {
                              router.navigate({
                                pathname: "/(tabs)/search",
                                params: { q: mood.title },
                              });
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Browse ${mood.title}`}
                          className="min-h-12 flex-row items-center overflow-hidden rounded-xl border border-l-5 border-border bg-surface active:bg-surface-elevated"
                        >
                          <Text
                            numberOfLines={1}
                            className="flex-1 px-3 py-2.5 text-xs font-bold tracking-tight text-foreground"
                          >
                            {mood.title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </ScrollView>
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
