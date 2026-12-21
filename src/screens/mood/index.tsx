import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Compass } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { ErrorRetryCard, SkeletonBlock } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { moodBrowseQueryOptions } from "@/services/ytmusic/queries";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export default function MoodScreen() {
  const { browseId, params, title } = useLocalSearchParams<{
    browseId: string;
    params?: string;
    title?: string;
  }>();
  const resolvedBrowseId = browseId ?? "";
  const { data, isPending, isRefetching, error, refetch } = useQuery(
    moodBrowseQueryOptions(
      resolvedBrowseId,
      params || undefined,
      title || undefined,
    ),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { secondary } = useThemeTokens();
  const headerTitle = title || data?.title || "Explore";
  const screenOptions = useMemo(() => ({ title: headerTitle }), [headerTitle]);
  const sections = data?.sections ?? [];
  const isCharts = resolvedBrowseId === "FEmusic_charts";
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {sections.length === 0 && isPending ? (
        <View className="w-full max-w-5xl gap-4 self-center px-4 pt-6">
          <SkeletonBlock className="h-6 w-44" />
          <View className="flex-row gap-3">
            <SkeletonBlock className="h-44 w-36" />
            <SkeletonBlock className="h-44 w-36" />
            <SkeletonBlock className="h-44 w-36" />
          </View>
          <SkeletonBlock className="h-16 w-full" />
          <SkeletonBlock className="h-16 w-full" />
        </View>
      ) : sections.length === 0 && error ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard
            title={`Unable to load ${headerTitle}`}
            message={error.message || "Unable to load this section."}
            onRetry={() => void refetch()}
          />
        </View>
      ) : (
        <FlashList
          data={sections}
          keyExtractor={(section) => section.id}
          contentContainerStyle={{ paddingBottom: 48 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              colorsClassName="accent-primary"
              progressBackgroundColorClassName="accent-surface-elevated"
            />
          }
          ListEmptyComponent={
            <View className="items-center px-6 py-20">
              <Compass size={32} color={secondary} />
              <Text className="mt-3 text-base font-bold text-foreground">
                Nothing to show yet
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                Pull down to retry or pick another mood from Explore.
              </Text>
            </View>
          }
          renderItem={({ item: section }) => (
            <View className="w-full max-w-5xl self-center">
              <HomeSectionView
                section={section}
                showIndex={isCharts}
                onMorePress={setSheetTrack}
              />
            </View>
          )}
        />
      )}
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </ScreenShell>
  );
}
