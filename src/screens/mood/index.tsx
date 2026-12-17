import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { MediaSectionCarousel } from "@/components/media/media-section-carousel";
import { AsyncContentState } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import { moodBrowseQueryOptions } from "@/services/ytmusic/queries";
export default function MoodScreen() {
  const { browseId, params, title } = useLocalSearchParams<{
    browseId: string;
    params?: string;
    title?: string;
  }>();
  const { data, isPending, error, refetch } = useQuery(
    moodBrowseQueryOptions(browseId ?? "", params || undefined),
  );
  const headerTitle = data?.title || title || "Mood & Genre";
  const screenOptions = useMemo(() => ({ title: headerTitle }), [headerTitle]);
  const sections = data?.sections ?? [];
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      {sections.length === 0 && (isPending || error) ? (
        <AsyncContentState
          loading={isPending}
          error={error ?? null}
          title="Unable to load mood mix"
          fallbackMessage="Unable to load mood section."
          onRetry={() => void refetch()}
        />
      ) : (
        <FlashList
          data={sections}
          keyExtractor={(section) => section.id}
          contentContainerStyle={{ paddingBottom: 48 }}
          renderItem={({ item: section }) => (
            <MediaSectionCarousel section={section} />
          )}
        />
      )}
    </ScreenShell>
  );
}
