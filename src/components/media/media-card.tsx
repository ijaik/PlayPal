import { Disc3, ListMusic, Play, UserRound } from "lucide-react-native";
import { Text, View } from "react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ExpoImage } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
import type { MediaCardItem } from "@/types/music";
type MediaCardProps = {
  item: MediaCardItem;
  onPress: () => void;
  cardWidth: number;
};
export function MediaCard({ item, onPress, cardWidth }: MediaCardProps) {
  const { secondary, onMedia } = useThemeTokens();
  const isArtist = item.kind === "artist";
  const kindLabel =
    item.kind === "album"
      ? "Album"
      : item.kind === "artist"
        ? "Artist"
        : item.kind === "playlist"
          ? "Playlist"
          : "Song";
  const FallbackIcon = isArtist
    ? UserRound
    : item.kind === "playlist"
      ? ListMusic
      : Disc3;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.subtitle ? `, ${item.subtitle}` : ""}, ${kindLabel}`}
      onPress={onPress}
      scaleTo={0.97}
      style={{ width: cardWidth }}
    >
      <View
        className={cn(
          "relative aspect-square w-full overflow-hidden border border-border bg-surface-elevated",
          isArtist ? "rounded-full" : "rounded-2xl",
        )}
      >
        {item.artworkUrl ? (
          <ExpoImage
            source={{ uri: item.artworkUrl }}
            recyclingKey={item.id}
            className="h-full w-full"
            contentFit="cover"
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <FallbackIcon size={32} color={secondary} />
          </View>
        )}
        {item.kind === "song" || item.kind === "video" ? (
          <View className="absolute bottom-2 right-2 h-8 w-8 items-center justify-center rounded-full bg-media-badge">
            <Play size={14} color={onMedia} fill={onMedia} />
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={2}
        className={cn(
          "mt-2 text-body-sm font-semibold leading-5 text-foreground",
          isArtist && "text-center",
        )}
      >
        {item.title}
      </Text>
      {item.subtitle ? (
        <Text
          numberOfLines={1}
          className={cn(
            "mt-0.5 text-xs font-medium text-muted",
            isArtist && "text-center",
          )}
        >
          {item.subtitle}
        </Text>
      ) : null}
    </PressableScale>
  );
}
