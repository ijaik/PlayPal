import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl } from "react-native";
import { HomeSectionView } from "@/components/media/home-section-view";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { AsyncContentState } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { moodBrowseQueryOptions } from "@/services/ytmusic/queries";
import type { Track } from "@/types/music";
export default function MoodScreen() {
  const { browseId, params, title } = useLocalSearchParams<{
    browseId: string;
    params?: string;
    title?: string;
  }>();
  const resolvedBrowseId = browseId ?? "";
  const { data, isPending, isRefetching, error, refetch } = useQuery(
    moodBrowseQueryOptions(resolvedBrowseId, params || undefined, title || undefined),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const headerTitle = title || data?.title || "Explore";
  const screenOptions = useMemo(() => ({ title: headerTitle }), [headerTitle]);
  const sections = data?.sections ?? [];
  const isCharts = resolvedBrowseId === "FEmusic_charts";
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {sections.length === 0 && (isPending || error) ? (
        <AsyncContentState
          loading={isPending}
          error={error ?? null}
          title={`Unable to load ${headerTitle}`}
          fallbackMessage="Unable to load this section."
          onRetry={() => void refetch()}
        />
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
          renderItem={({ item: section }) => (
            <HomeSectionView
              section={section}
              showIndex={isCharts}
              onMorePress={setSheetTrack}
            />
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
