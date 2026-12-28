import {
  CheckCircle2,
  Download,
  Heart,
  MoreVertical,
  Play,
} from "lucide-react-native";
import { memo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { ArtworkThumb } from "@/components/media/artwork-thumb";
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
  const isActive = usePlayerStore(
    (s) => s.currentTrack?.videoId === track.videoId,
  );
  const isPlaying = usePlayerStore(
    (s) => s.currentTrack?.videoId === track.videoId && s.isPlaying,
  );
  const isLiked = useLibraryStore((s) => s.likedIds.has(track.videoId));
  const isDownloaded = useLibraryStore((s) =>
    s.downloadedIds.has(track.videoId),
  );
  const isDownloading = useLibraryStore((s) =>
    s.downloadingIds.has(track.videoId),
  );
  const { primary, secondary, success, onMedia } = useThemeTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artistNames}`}
      accessibilityState={{
        selected: isActive,
        busy: isDownloading,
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
      <ArtworkThumb
        uri={track.artworkThumbUrl || track.artworkUrl}
        recyclingKey={track.videoId}
        fallbackColor={secondary}
        className="h-12 w-12 rounded-xl"
        overlayMode={isActive ? (isPlaying ? "playing" : "paused") : "none"}
        onMediaColor={onMedia}
      />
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
          ) : isDownloading ? (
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
            void useLibraryStore
              .getState()
              .toggleLike(track)
              .catch(() =>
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
            {isDownloading ? (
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
