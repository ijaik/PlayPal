import { router } from "expo-router";
import { Music2, Pause, Play, SkipForward } from "lucide-react-native";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { ExpoImage } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { usePlayerStore } from "@/stores/use-player-store";
import { useProgressStore } from "@/stores/use-progress-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
function MiniPlayerProgress() {
  const widthSV = useSharedValue(0);
  const progressSV = useSharedValue(0);
  useEffect(() => {
    const sync = (s: { currentTime: number; duration: number }) => {
      progressSV.set(
        s.duration > 0
          ? Math.min(1, Math.max(0, s.currentTime / s.duration))
          : 0,
      );
    };
    sync(useProgressStore.getState());
    return useProgressStore.subscribe(sync);
  }, [progressSV]);
  const barStyle = useAnimatedStyle(() => {
    const w = widthSV.get();
    const r = progressSV.get();
    if (w <= 0) {
      return { transform: [{ scaleX: 0 }] };
    }
    return {
      transform: [{ translateX: -((1 - r) * w) / 2 }, { scaleX: r }],
    };
  });
  return (
    <View
      onLayout={(e) => {
        widthSV.set(e.nativeEvent.layout.width);
      }}
      className="h-[2.5px] w-full overflow-hidden bg-border"
    >
      <Animated.View className="h-full w-full bg-primary" style={barStyle} />
    </View>
  );
}
function MiniPlayerArt({
  track,
  mutedColor,
}: {
  track: Track;
  mutedColor: string;
}) {
  const artUri = track.artworkThumbUrl || track.artworkUrl;
  if (artUri) {
    return (
      <ExpoImage
        source={{ uri: artUri }}
        className="h-full w-full"
        contentFit="cover"
      />
    );
  }
  return (
    <View className="h-full w-full items-center justify-center">
      <Music2 size={18} color={mutedColor} />
    </View>
  );
}
function MiniPlayPauseButton({
  busy,
  isPlaying,
  primaryForeground,
  onPress,
}: {
  busy: boolean;
  isPlaying: boolean;
  primaryForeground: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? "Pause" : "Play"}
      accessibilityState={{ busy }}
      onPress={(e) => {
        e.stopPropagation();
        onPress();
      }}
      className="h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
    >
      {busy ? (
        <ActivityIndicator
          size="small"
          colorClassName="accent-primary-foreground"
        />
      ) : isPlaying ? (
        <Pause size={18} color={primaryForeground} fill={primaryForeground} />
      ) : (
        <Play size={18} color={primaryForeground} fill={primaryForeground} />
      )}
    </Pressable>
  );
}
export function MiniPlayer({ compact = false }: { compact?: boolean }) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const { foreground, muted, primaryForeground } = useThemeTokens();
  if (!currentTrack) {
    return null;
  }
  const busy = isResolving || isBuffering;
  const openPlayer = () => {
    router.push("/player");
  };
  if (compact) {
    return (
      <View className="items-center gap-2 px-2 pb-2">
        <Pressable
          onPress={openPlayer}
          accessibilityRole="button"
          accessibilityLabel={`Open player for ${currentTrack.title} by ${currentTrack.artistNames}`}
          className="h-12 w-12 overflow-hidden rounded-xl border border-border bg-surface-elevated"
        >
          <MiniPlayerArt track={currentTrack} mutedColor={muted} />
        </Pressable>
        <MiniPlayPauseButton
          busy={busy}
          isPlaying={isPlaying}
          primaryForeground={primaryForeground}
          onPress={togglePlayPause}
        />
      </View>
    );
  }
  return (
    <View className="mx-2.5 mb-2 overflow-hidden rounded-2xl bg-surface-elevated">
      <MiniPlayerProgress />
      <Pressable
        onPress={openPlayer}
        accessibilityRole="button"
        accessibilityLabel={`Open player for ${currentTrack.title} by ${currentTrack.artistNames}`}
        className="flex-row items-center gap-3 px-2.5 py-2 active:opacity-90"
      >
        <View className="h-11 w-11 overflow-hidden rounded-xl bg-surface">
          <MiniPlayerArt track={currentTrack} mutedColor={muted} />
        </View>
        <View className="flex-1 justify-center">
          <Text
            numberOfLines={1}
            className="text-sm font-bold tracking-tight text-foreground"
          >
            {currentTrack.title}
          </Text>
          <Text
            numberOfLines={1}
            className={cn(
              "mt-0.5 text-xs font-medium",
              playbackError ? "text-danger" : "text-muted",
            )}
          >
            {playbackError || currentTrack.artistNames}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <MiniPlayPauseButton
            busy={busy}
            isPlaying={isPlaying}
            primaryForeground={primaryForeground}
            onPress={togglePlayPause}
          />
          <Pressable
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Skip to next song"
            onPress={(e) => {
              e.stopPropagation();
              void skipNext();
            }}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface"
          >
            <SkipForward size={18} color={foreground} />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}
