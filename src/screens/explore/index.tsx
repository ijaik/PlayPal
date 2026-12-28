import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Flame, TrendingUp } from "lucide-react-native";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  ErrorRetryCard,
  InlineRetryBanner,
  SafeArea,
  ScreenTitle,
  SectionHeader,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { chunkItems } from "@/lib/format";
import { openMoodBrowse } from "@/lib/navigation";
import {
  CHARTS_BROWSE_ID,
  NEW_RELEASES_BROWSE_ID,
} from "@/services/ytmusic/api";
import { exploreQueryOptions } from "@/services/ytmusic/queries";
import { useThemeTokens } from "@/theme/tokens";
import type { MoodGenreItem, Track } from "@/types/music";
export default function ExploreScreen() {
  const { data, isLoading, fetchStatus, isRefetching, error, refetch } =
    useQuery(exploreQueryOptions());
  const isPausedOffline = fetchStatus === "paused" && !data;
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { primary } = useThemeTokens();
  const { isExpanded } = useLayoutMetrics();
  const sections = data?.sections ?? [];
  const moods = useMemo(() => data?.moods ?? [], [data?.moods]);
  const topButtons = useMemo(() => data?.topButtons ?? [], [data?.topButtons]);
  const shortcuts = useMemo(() => {
    const chartsBtn = topButtons.find(
      (b) => b.browseId === CHARTS_BROWSE_ID || /charts/i.test(b.title),
    );
    const newReleasesBtn = topButtons.find(
      (b) =>
        b.browseId === NEW_RELEASES_BROWSE_ID ||
        /new\s*releases/i.test(b.title),
    );
    return [
      {
        key: "charts",
        label: "Charts",
        subtitle: "Global & local",
        browseId: chartsBtn?.browseId ?? CHARTS_BROWSE_ID,
        params: chartsBtn?.params,
        Icon: TrendingUp,
      },
      {
        key: "new",
        label: "New Releases",
        subtitle: "Fresh drops",
        browseId: newReleasesBtn?.browseId ?? NEW_RELEASES_BROWSE_ID,
        params: newReleasesBtn?.params,
        Icon: Flame,
      },
    ];
  }, [topButtons]);
  const moodRows = isExpanded ? 2 : 3;
  const moodColumns = useMemo<MoodGenreItem[][]>(
    () => chunkItems(moods, moodRows),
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
                    onPress={() => openMoodBrowse(browseId, label, params)}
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
            {isLoading && sections.length === 0 ? (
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
            {(isPausedOffline || error) &&
            sections.length === 0 &&
            moods.length === 0 ? (
              <ErrorRetryCard
                title={
                  isPausedOffline ? "You are offline" : "Unable to load Explore"
                }
                message={
                  isPausedOffline
                    ? "Connect to the internet to browse charts and moods."
                    : error?.message || "Unable to load Explore."
                }
                onRetry={() => void refetch()}
              />
            ) : null}
            {error && (sections.length > 0 || moods.length > 0) ? (
              <InlineRetryBanner
                message="Could not refresh Explore. Showing saved items."
                onRetry={() => void refetch()}
              />
            ) : null}
            {moodColumns.length > 0 ? (
              <View>
                <SectionHeader
                  title="Moods & Genres"
                  subtitle="Pick your vibe"
                />
                <FlatList
                  horizontal
                  data={moodColumns}
                  keyExtractor={(_, colIdx) => `mood-col-${colIdx}`}
                  initialNumToRender={4}
                  maxToRenderPerBatch={4}
                  windowSize={3}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 16,
                    paddingBottom: 4,
                    gap: 10,
                  }}
                  renderItem={({ item: column, index: colIdx }) => (
                    <View className="w-40 gap-2">
                      {column.map((mood, rowIdx) => (
                        <PressableScale
                          key={`${mood.title}-${colIdx}-${rowIdx}`}
                          scaleTo={0.97}
                          onPress={() => {
                            if (mood.browseId)
                              openMoodBrowse(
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
                  )}
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isLoading &&
          !isPausedOffline &&
          !error &&
          moods.length === 0 &&
          data ? (
            <View className="items-center px-6 py-16">
              <Text className="text-base font-bold text-foreground">
                Nothing to explore yet
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                Pull down to retry loading charts and moods.
              </Text>
            </View>
          ) : null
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
