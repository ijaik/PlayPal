import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Flame, TrendingUp } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  ErrorRetryCard,
  SafeArea,
  ScreenTitle,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { exploreQueryOptions } from "@/services/ytmusic/queries";
import { useThemeTokens } from "@/theme/tokens";
import type { MoodGenreItem, Track } from "@/types/music";
function openBrowsePage(
  browseId: string,
  title: string,
  params?: string,
): void {
  router.push({
    pathname: "/mood",
    params: { browseId, params: params ?? "", title },
  });
}
function chunkIntoColumns<T>(items: readonly T[], rows: number): T[][] {
  const columns: T[][] = [];
  for (let i = 0; i < items.length; i += rows)
    columns.push(items.slice(i, i + rows));
  return columns;
}
export default function ExploreScreen() {
  const { data, isPending, isRefetching, error, refetch } = useQuery(
    exploreQueryOptions(),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { primary } = useThemeTokens();
  const { isExpanded } = useLayoutMetrics();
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
        subtitle: "Global & local",
        browseId: chartsBtn?.browseId ?? "FEmusic_charts",
        params: chartsBtn?.params,
        Icon: TrendingUp,
      },
      {
        key: "new",
        label: "New Releases",
        subtitle: "Fresh drops",
        browseId: newReleasesBtn?.browseId ?? "FEmusic_new_releases",
        params: newReleasesBtn?.params,
        Icon: Flame,
      },
    ];
  }, [topButtons]);
  const moodRows = isExpanded ? 2 : 3;
  const moodColumns = useMemo<MoodGenreItem[][]>(
    () => chunkIntoColumns(moods, moodRows),
    [moodRows, moods],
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
          <View className="w-full max-w-5xl self-center">
            <ScreenTitle title="Explore" />
            <View className="flex-row gap-3 px-4 pt-2">
              {shortcuts.map(
                ({ key, label, subtitle, browseId, params, Icon }) => (
                  <PressableScale
                    key={key}
                    onPress={() => openBrowsePage(browseId, label, params)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${label}`}
                    className="flex-1"
                    containerClassName="min-h-24 flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5"
                  >
                    <View className="h-11 w-11 items-center justify-center rounded-full bg-moment-soft">
                      <Icon size={20} color={primary} />
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text
                        numberOfLines={1}
                        className="text-sm font-bold tracking-tight text-foreground"
                      >
                        {label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="mt-0.5 text-xs font-medium text-muted"
                      >
                        {subtitle}
                      </Text>
                    </View>
                  </PressableScale>
                ),
              )}
            </View>
            {isPending && sections.length === 0 ? (
              <View className="gap-4 px-4 pt-6">
                <SkeletonBlock className="h-6 w-40" />
                <SkeletonBlock className="h-28 w-full" />
                <SkeletonBlock className="h-6 w-36" />
                <View className="flex-row gap-3">
                  <SkeletonBlock className="h-44 w-36" />
                  <SkeletonBlock className="h-44 w-36" />
                  <SkeletonBlock className="h-44 w-36" />
                </View>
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
                        <PressableScale
                          key={`${mood.title}-${colIdx}-${rowIdx}`}
                          scaleTo={0.97}
                          onPress={() => {
                            if (mood.browseId)
                              openBrowsePage(
                                mood.browseId,
                                mood.title,
                                mood.params,
                              );
                            else
                              router.navigate({
                                pathname: "/(tabs)/search",
                                params: { q: mood.title },
                              });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Browse ${mood.title}`}
                          containerClassName="min-h-12 justify-center rounded-xl border border-border bg-surface px-3.5 py-2.5"
                        >
                          <Text
                            numberOfLines={1}
                            className="text-xs font-bold tracking-tight text-foreground"
                          >
                            {mood.title}
                          </Text>
                        </PressableScale>
                      ))}
                    </View>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: section }) => (
          <View className="w-full max-w-5xl self-center">
            <HomeSectionView
              section={section}
              showIndex
              onMorePress={setSheetTrack}
            />
          </View>
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
