import { ScrollView, View } from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { SectionHeader } from "@/components/ui/primitives";
import { openMediaCard } from "@/lib/navigation";
import type { HomeSection, Track } from "@/types/music";
export function MediaSectionCarousel({
  section,
  subtitle,
}: {
  section: HomeSection;
  subtitle?: string;
}) {
  const siblingTracks = section.items
    .map((item) => item.track)
    .filter((t): t is Track => Boolean(t));
  return (
    <View>
      <SectionHeader title={section.title} subtitle={subtitle} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3.5 px-4 pb-1"
      >
        {section.items.map((item) => (
          <MediaCard
            key={item.id}
            item={item}
            onPress={() => openMediaCard(item, siblingTracks)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
