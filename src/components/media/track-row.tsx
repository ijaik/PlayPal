import {
  CheckCircle2,
  Download,
  Heart,
  MoreVertical,
  Music2,
  Play,
} from "lucide-react-native";
import { memo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useShallow } from "zustand/react/shallow";
import { EqualizerBars } from "@/components/ui/equalizer-bars";
import { ExpoImage } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
type TrackRowProps = {
  track: Track;
  index?: number;
  showIndex?: boolean;
  onPress: () => void;
  onMorePress?: (track: Track) => void;
  className?: string;
};
export const TrackRow = memo(function TrackRow({
  track,
  index,
  showIndex = false,
  onPress,
  onMorePress,
  className,
}: TrackRowProps) {
  const { currentVideoId, isPlaying } = usePlayerStore(
    useShallow((s) => ({
      currentVideoId: s.currentTrack?.videoId,
      isPlaying: s.isPlaying,
    })),
  );
  const { isLiked, isDownloaded, downloadProgress, toggleLike } =
    useLibraryStore(
      useShallow((s) => ({
        isLiked: s.likedIds.has(track.videoId),
        isDownloaded: s.downloadedIds.has(track.videoId),
        downloadProgress: s.downloadProgress[track.videoId],
        toggleLike: s.toggleLike,
      })),
    );
  const { primary, secondary, success, onMedia } = useThemeTokens();
  const isActive = currentVideoId === track.videoId;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artistNames}`}
      accessibilityState={{
        selected: isActive,
        busy: typeof downloadProgress === "number",
      }}
      onPress={onPress}
      onLongPress={() => {
        if (onMorePress) onMorePress(track);
      }}
      className={cn(
        "flex-row items-center gap-3 rounded-2xl px-3 py-2.5 active:bg-surface-elevated",
        isActive ? "bg-moment-soft/60" : "bg-transparent",
        className,
      )}
    >
      {showIndex && typeof index === "number" ? (
        <View className="w-6 items-center justify-center">
          {isActive ? (
            <Play size={14} color={primary} fill={primary} />
          ) : (
            <Text className="text-xs font-medium text-muted">{index + 1}</Text>
          )}
        </View>
      ) : null}
      <View className="relative h-12 w-12 overflow-hidden rounded-xl bg-surface-elevated">
        {track.artworkThumbUrl || track.artworkUrl ? (
          <ExpoImage
            source={{ uri: track.artworkThumbUrl || track.artworkUrl }}
            recyclingKey={track.videoId}
            className="h-full w-full"
            contentFit="cover"
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Music2 size={18} color={secondary} />
          </View>
        )}
        {isActive ? (
          <View className="absolute inset-0 items-center justify-center bg-scrim">
            {isPlaying ? (
              <EqualizerBars playing color={onMedia} height={14} />
            ) : (
              <Play size={14} color={onMedia} fill={onMedia} />
            )}
          </View>
        ) : null}
      </View>
      <View className="flex-1 justify-center">
        <Text
          numberOfLines={1}
          className={cn(
            "text-body font-semibold leading-5",
            isActive ? "text-primary" : "text-foreground",
          )}
        >
          {track.title}
        </Text>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          {isDownloaded ? (
            <CheckCircle2 size={12} color={success} />
          ) : typeof downloadProgress === "number" ? (
            <ActivityIndicator size="small" colorClassName="accent-primary" />
          ) : null}
          <Text
            numberOfLines={1}
            className="flex-1 text-xs font-medium text-muted"
          >
            {track.artistNames}
          </Text>
        </View>
      </View>
      <View className="flex-row items-center gap-2">
        {track.durationText && track.durationText !== "0:00" ? (
          <Text className="mr-1 font-mono text-caption text-muted">
            {track.durationText}
          </Text>
        ) : null}
        <Pressable
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={
            isLiked
              ? `Remove ${track.title} from liked songs`
              : `Like ${track.title}`
          }
          accessibilityState={{ selected: isLiked }}
          onPress={() => {
            void toggleLike(track).catch(() =>
              useUiStore.getState().showToast({
                message: "Unable to update like.",
                tone: "error",
              }),
            );
          }}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
        >
          <Heart
            size={16}
            color={isLiked ? primary : secondary}
            fill={isLiked ? primary : "transparent"}
          />
        </Pressable>
        {onMorePress ? (
          <Pressable
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${track.title}`}
            onPress={() => onMorePress(track)}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
          >
            {typeof downloadProgress === "number" ? (
              <Download size={16} color={primary} />
            ) : (
              <MoreVertical size={16} color={secondary} />
            )}
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
});
