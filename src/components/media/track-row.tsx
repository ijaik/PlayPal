import * as Haptics from "expo-haptics";
import {
  CheckCircle2,
  Download,
  Heart,
  MoreVertical,
  Music2,
  Play,
} from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useShallow } from "zustand/react/shallow";
import { ExpoImage } from "@/components/ui/primitives";
import { useThemeColor } from "@/lib/use-theme-color";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { Track } from "@/types/music";
type TrackRowProps = {
  track: Track;
  index?: number;
  showIndex?: boolean;
  onPress: () => void;
  onMorePress?: (track: Track) => void;
  className?: string;
};
export function TrackRow({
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
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const mutedColor = useThemeColor("--color-muted", "#A3A3A3");
  const successColor = useThemeColor("--color-success", "#70C995");
  const onMediaColor = useThemeColor("--color-on-media", "#FFFFFF");
  const isActive = currentVideoId === track.videoId;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artistNames}`}
      accessibilityState={{
        selected: isActive,
        busy: typeof downloadProgress === "number",
      }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      onLongPress={() => {
        if (onMorePress) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onMorePress(track);
        }
      }}
      className={`flex-row items-center gap-3 rounded-2xl px-3 py-2.5 active:bg-surface-elevated ${
        isActive ? "bg-moment-soft/60" : "bg-transparent"
      } ${className ?? ""}`}
    >
      {showIndex && typeof index === "number" ? (
        <View className="w-6 items-center justify-center">
          {isActive ? (
            <Play size={14} color={primaryColor} fill={primaryColor} />
          ) : (
            <Text className="text-xs font-medium text-muted">{index + 1}</Text>
          )}
        </View>
      ) : null}
      <View className="relative h-12 w-12 overflow-hidden rounded-xl bg-surface-elevated">
        {track.artworkThumbUrl || track.artworkUrl ? (
          <ExpoImage
            source={{ uri: track.artworkThumbUrl || track.artworkUrl }}
            className="h-full w-full"
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <Music2 size={18} color={mutedColor} />
          </View>
        )}
        {isActive ? (
          <View className="absolute inset-0 items-center justify-center bg-scrim">
            {isPlaying ? (
              <View className="flex-row items-end gap-0.5">
                <View className="h-2.5 w-1 rounded-full bg-primary" />
                <View className="h-4 w-1 rounded-full bg-primary" />
                <View className="h-3 w-1 rounded-full bg-primary" />
              </View>
            ) : (
              <Play size={14} color={onMediaColor} fill={onMediaColor} />
            )}
          </View>
        ) : null}
      </View>
      <View className="flex-1 justify-center">
        <Text
          numberOfLines={1}
          className={`text-[15px] font-semibold leading-5 ${
            isActive ? "text-primary" : "text-foreground"
          }`}
        >
          {track.title}
        </Text>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          {isDownloaded ? (
            <CheckCircle2 size={12} color={successColor} />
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
          <Text className="mr-1 font-mono text-[11px] text-muted">
            {track.durationText}
          </Text>
        ) : null}
        <Pressable
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={
            isLiked
              ? `Remove ${track.title} from liked songs`
              : `Like ${track.title}`
          }
          accessibilityState={{ selected: isLiked }}
          onPress={() => {
            void Haptics.selectionAsync();
            void toggleLike(track);
          }}
          className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-elevated"
        >
          <Heart
            size={16}
            color={isLiked ? primaryColor : mutedColor}
            fill={isLiked ? primaryColor : "transparent"}
          />
        </Pressable>
        {onMorePress ? (
          <Pressable
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${track.title}`}
            onPress={() => onMorePress(track)}
            className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-elevated"
          >
            {typeof downloadProgress === "number" ? (
              <Download size={16} color={primaryColor} />
            ) : (
              <MoreVertical size={16} color={mutedColor} />
            )}
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}
