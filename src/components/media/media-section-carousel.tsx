import { FlashList } from "@shopify/flash-list";
import { View } from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { SectionHeader } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { openMediaCard } from "@/lib/navigation";
import type { HomeSection, Track } from "@/types/music";
function HorizontalCardGap() {
  return <View className="w-3.5" />;
}
export function MediaSectionCarousel({
  section,
  subtitle,
}: {
  section: HomeSection;
  subtitle?: string;
}) {
  const { cardWidth } = useLayoutMetrics();
  const siblingTracks = section.items
    .map((item) => item.track)
    .filter((t): t is Track => Boolean(t));
  return (
    <View>
      <SectionHeader title={section.title} subtitle={subtitle} />
      <FlashList
        horizontal
        data={section.items}
        keyExtractor={(item) => item.id}
        drawDistance={300}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4 }}
        ItemSeparatorComponent={HorizontalCardGap}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            cardWidth={cardWidth}
            onPress={() => openMediaCard(item, siblingTracks)}
          />
        )}
      />
    </View>
  );
}
