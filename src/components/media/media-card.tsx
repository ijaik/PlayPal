import * as Haptics from "expo-haptics";
import { Disc3, ListMusic, Play, UserRound } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ExpoImage } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
import type { MediaCardItem } from "@/types/music";
type MediaCardProps = {
  item: MediaCardItem;
  onPress: () => void;
  widthClassName?: string;
};
export function RailCard({
  title,
  subtitle,
  artworkUrl,
  fallbackIcon,
  accessibilityLabel,
  onPress,
}: {
  title: string;
  subtitle: string;
  artworkUrl?: string | null;
  fallbackIcon?: ReactNode;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className="w-33 overflow-hidden rounded-2xl bg-surface active:opacity-80"
    >
      <View className="h-33 w-full items-center justify-center bg-surface-elevated">
        {artworkUrl ? (
          <ExpoImage
            source={{ uri: artworkUrl }}
            className="h-full w-full"
            contentFit="cover"
            transition={150}
          />
        ) : (
          (fallbackIcon ?? null)
        )}
      </View>
      <View className="px-2.5 py-2">
        <Text
          numberOfLines={1}
          className="text-xs font-bold tracking-tight text-foreground"
        >
          {title}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 text-caption text-muted">
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
export function MediaCard({ item, onPress, widthClassName }: MediaCardProps) {
  const { muted, onMedia } = useThemeTokens();
  const { cardWidth } = useLayoutMetrics();
  const isArtist = item.kind === "artist";
  const kindLabel =
    item.kind === "album"
      ? "Album"
      : item.kind === "artist"
        ? "Artist"
        : "Playlist";
  const FallbackIcon = isArtist
    ? UserRound
    : item.kind === "playlist"
      ? ListMusic
      : Disc3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.subtitle ? `, ${item.subtitle}` : ""}, ${kindLabel}`}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={widthClassName ? undefined : { width: cardWidth }}
      className={cn("active:opacity-85", widthClassName)}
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
            className="h-full w-full"
            contentFit="cover"
            transition={180}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <FallbackIcon size={32} color={muted} />
          </View>
        )}
        {(item.kind === "song" || item.kind === "video") && (
          <View className="absolute bottom-2 right-2 h-8 w-8 items-center justify-center rounded-full bg-media-badge">
            <Play size={14} color={onMedia} fill={onMedia} />
          </View>
        )}
      </View>
      <Text
        numberOfLines={2}
        className={cn(
          "mt-2 text-body-sm font-semibold leading-4 text-foreground",
          isArtist && "text-center",
        )}
      >
        {item.title}
      </Text>
      {item.subtitle ? (
        <Text
          numberOfLines={1}
          className={cn("mt-0.5 text-xs text-muted", isArtist && "text-center")}
        >
          {item.subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}
