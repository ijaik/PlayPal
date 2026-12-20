import { FlashList } from "@shopify/flash-list";
import { View } from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { SectionHeader } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { openMediaCard } from "@/lib/navigation";
import type { HomeSection, MediaCardItem, Track } from "@/types/music";
function HorizontalCardGap() {
  return <View className="w-3.5" />;
}
export function MediaRail({
  title,
  items,
  subtitle,
  actionLabel,
  onActionPress,
  onItemPress,
  containerClassName,
}: {
  title: string;
  items: MediaCardItem[];
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  onItemPress?: (item: MediaCardItem, index: number) => void;
  containerClassName?: string;
}) {
  const { cardWidth } = useLayoutMetrics();
  const siblingTracks = onItemPress
    ? []
    : items.map((item) => item.track).filter((t): t is Track => Boolean(t));
  return (
    <View className={containerClassName}>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        actionLabel={actionLabel}
        onActionPress={onActionPress}
      />
      <FlashList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        drawDistance={300}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4 }}
        ItemSeparatorComponent={HorizontalCardGap}
        renderItem={({ item, index }) => (
          <MediaCard
            item={item}
            cardWidth={cardWidth}
            onPress={() =>
              onItemPress
                ? onItemPress(item, index)
                : openMediaCard(item, siblingTracks)
            }
          />
        )}
      />
    </View>
  );
}
export function MediaSectionCarousel({
  section,
  subtitle,
}: {
  section: HomeSection;
  subtitle?: string;
}) {
  return <MediaRail title={section.title} items={section.items} subtitle={subtitle} />;
}
