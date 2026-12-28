import { useCallback, useMemo } from "react";
import { FlatList, View } from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { SectionHeader } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { openMediaCard } from "@/lib/navigation";
import type { MediaCardItem, Track } from "@/types/music";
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
  const siblingTracks = useMemo(
    () =>
      onItemPress
        ? []
        : items.map((item) => item.track).filter((t): t is Track => Boolean(t)),
    [items, onItemPress],
  );
  const renderItem = useCallback(
    ({ item, index }: { item: MediaCardItem; index: number }) => (
      <MediaCard
        item={item}
        cardWidth={cardWidth}
        onPress={() =>
          onItemPress
            ? onItemPress(item, index)
            : openMediaCard(item, siblingTracks)
        }
      />
    ),
    [cardWidth, onItemPress, siblingTracks],
  );
  return (
    <View className={containerClassName}>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        actionLabel={actionLabel}
        onActionPress={onActionPress}
      />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4 }}
        ItemSeparatorComponent={HorizontalCardGap}
        renderItem={renderItem}
      />
    </View>
  );
}
