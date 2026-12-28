import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { Compass } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import {
  ErrorRetryCard,
  InlineRetryBanner,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { CHARTS_BROWSE_ID } from "@/services/ytmusic/api";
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
  const { data, isLoading, fetchStatus, isRefetching, error, refetch } =
    useQuery(
      moodBrowseQueryOptions(
        resolvedBrowseId,
        params || undefined,
        title || undefined,
      ),
    );
  const isPausedOffline = fetchStatus === "paused" && !data;
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const { secondary } = useThemeTokens();
  const headerTitle = title || data?.title || "Explore";
  const screenOptions = useMemo(() => ({ title: headerTitle }), [headerTitle]);
  const sections = data?.sections ?? [];
  const isCharts = resolvedBrowseId === CHARTS_BROWSE_ID;
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {sections.length === 0 && isLoading ? (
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
      ) : sections.length === 0 && (isPausedOffline || error) ? (
        <View className="flex-1 justify-center">
          <ErrorRetryCard
            title={
              isPausedOffline
                ? "You are offline"
                : `Unable to load ${headerTitle}`
            }
            message={
              isPausedOffline
                ? "Connect to the internet to browse this section."
                : error?.message || "Unable to load this section."
            }
            onRetry={() => void refetch()}
          />
        </View>
      ) : (
        <FlashList
          data={sections}
          keyExtractor={(section) => section.id}
          contentContainerStyle={{ paddingBottom: 48 }}
          ListHeaderComponent={
            error && sections.length > 0 ? (
              <InlineRetryBanner
                message="Could not refresh. Showing saved items."
                onRetry={() => void refetch()}
              />
            ) : null
          }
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
