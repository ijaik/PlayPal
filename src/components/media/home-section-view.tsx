import { View } from "react-native";
import { MediaRail } from "@/components/media/media-section-carousel";
import { TrackRow } from "@/components/media/track-row";
import { SectionHeader } from "@/components/ui/primitives";
import { usePlayerStore } from "@/stores/use-player-store";
import type { HomeSection, Track } from "@/types/music";
export function HomeSectionView({
  section,
  showIndex = false,
  onMorePress,
}: {
  section: HomeSection;
  showIndex?: boolean;
  onMorePress: (track: Track) => void;
}) {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const sectionTracks = section.items
    .map((item) => item.track)
    .filter((t): t is Track => Boolean(t));
  if (section.layout === "tracks" && sectionTracks.length > 0) {
    return (
      <View>
        <SectionHeader
          title={section.title}
          subtitle={section.strapline}
          actionLabel="Play all"
          onActionPress={() => void playCollection(sectionTracks)}
        />
        <View className="px-2">
          {sectionTracks.slice(0, 6).map((track, idx) => (
            <TrackRow
              key={`${track.videoId}-${idx}`}
              track={track}
              index={idx}
              showIndex={showIndex}
              onPress={() => void playTrack(track, sectionTracks, idx)}
              onMorePress={onMorePress}
            />
          ))}
        </View>
      </View>
    );
  }
  return (
    <MediaRail
      title={section.title}
      items={section.items}
      subtitle={section.strapline}
    />
  );
}
