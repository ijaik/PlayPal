import { router } from "expo-router";
import { AlertCircle, Pause, Play, SkipForward } from "lucide-react-native";
import { useCallback } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { ArtworkThumb } from "@/components/media/artwork-thumb";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useHorizontalSkipGesture } from "@/hooks/use-horizontal-skip-gesture";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { useProgressRatioSharedValue } from "@/hooks/use-progress-ratio";
import { cn } from "@/lib/cn";
import { project } from "@/lib/motion";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
function MiniPlayerProgress() {
  const widthSV = useSharedValue(0);
  const progressSV = useProgressRatioSharedValue();
  const barStyle = useAnimatedStyle(() => {
    const w = widthSV.get();
    const r = progressSV.get();
    if (w <= 0) return { transform: [{ scaleX: 0 }] };
    return {
      transform: [{ translateX: -((1 - r) * w) / 2 }, { scaleX: r }],
    };
  });
  return (
    <View
      onLayout={(e) => {
        widthSV.set(e.nativeEvent.layout.width);
      }}
      className="h-0.5 w-full overflow-hidden bg-border"
    >
      <Animated.View className="h-full w-full bg-primary" style={barStyle} />
    </View>
  );
}
function MiniPlayerArt({
  track,
  isPlaying,
  mutedColor,
  onMediaColor,
}: {
  track: Track;
  isPlaying: boolean;
  mutedColor: string;
  onMediaColor: string;
}) {
  const artUri = track.artworkThumbUrl || track.artworkUrl;
  return (
    <ArtworkThumb
      uri={artUri}
      recyclingKey={track.videoId}
      fallbackColor={mutedColor}
      className="h-11 w-11 rounded-xl bg-surface"
      overlayMode={isPlaying ? "playing" : "none"}
      onMediaColor={onMediaColor}
      equalizerHeight={12}
    />
  );
}
export function MiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const skipPrevious = usePlayerStore((s) => s.skipPrevious);
  const offlineNotice = usePlayerStore((s) => s.offlineNotice);
  const { isExpanded } = useLayoutMetrics();
  const { foreground, secondary, primaryForeground, onMedia, danger } =
    useThemeTokens();
  const dragX = useSharedValue(0);
  const openPlayer = useCallback(() => {
    router.navigate("/player");
  }, []);
  const handleSkipNext = useCallback(() => {
    void skipNext();
  }, [skipNext]);
  const handleSkipPrev = useCallback(() => {
    void skipPrevious();
  }, [skipPrevious]);
  const swipePan = useHorizontalSkipGesture({
    dragX,
    maxDrag: 140,
    projectedThreshold: 72,
    distanceThreshold: 64,
    failOffsetY: 14,
    onSkipNext: handleSkipNext,
    onSkipPrev: handleSkipPrev,
  });
  const pullUpPan = usePanGesture({
    maxPointers: 1,
    activeOffsetY: -12,
    failOffsetX: [-18, 18],
    onDeactivate: (e) => {
      if (e.canceled) return;
      const projected = e.translationY + project(e.velocityY, 0.99);
      if (projected < -60 || e.translationY < -36) scheduleOnRN(openPlayer);
    },
  });
  const tap = useTapGesture({
    onDeactivate: (e) => {
      if (!e.canceled) scheduleOnRN(openPlayer);
    },
  });
  const gesture = useCompetingGestures(pullUpPan, swipePan, tap);
  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.get() }],
  }));
  if (!currentTrack) return null;
  const busy = isResolving || isBuffering;
  return (
    <View className="px-3 pb-2">
      <View
        className={cn(
          "w-full overflow-hidden rounded-2xl border border-border-strong bg-surface-elevated",
          isExpanded && "max-w-2xl self-center",
        )}
      >
        <View className="flex-row items-center gap-2 px-2.5 py-2">
          <GestureDetector gesture={gesture}>
            <Animated.View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`Open player for ${currentTrack.title} by ${currentTrack.artistNames}`}
              accessibilityActions={[
                { name: "activate", label: "Open full player" },
                { name: "increment", label: "Next song" },
                { name: "decrement", label: "Previous song" },
              ]}
              onAccessibilityAction={(evt) => {
                if (evt.nativeEvent.actionName === "increment")
                  handleSkipNext();
                else if (evt.nativeEvent.actionName === "decrement")
                  handleSkipPrev();
                else openPlayer();
              }}
              style={contentStyle}
              className="flex-1 flex-row items-center gap-3"
            >
              <MiniPlayerArt
                track={currentTrack}
                isPlaying={isPlaying}
                mutedColor={secondary}
                onMediaColor={onMedia}
              />
              <View className="flex-1 justify-center">
                <Text
                  numberOfLines={1}
                  className="text-sm font-bold tracking-tight text-foreground"
                >
                  {currentTrack.title}
                </Text>
                <View className="mt-0.5 flex-row items-center gap-1">
                  {playbackError ? (
                    <AlertCircle size={12} color={danger} />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={cn(
                      "flex-1 text-xs font-medium",
                      playbackError || offlineNotice
                        ? "text-foreground"
                        : "text-foreground/75",
                    )}
                  >
                    {playbackError || offlineNotice || currentTrack.artistNames}
                  </Text>
                </View>
              </View>
            </Animated.View>
          </GestureDetector>
          <View className="flex-row items-center gap-1.5">
            <PressableScale
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? "Pause" : "Play"}
              accessibilityState={{ busy }}
              onPress={togglePlayPause}
              containerClassName="h-11 w-11 items-center justify-center rounded-full bg-primary"
            >
              {busy ? (
                <ActivityIndicator
                  size="small"
                  colorClassName="accent-primary-foreground"
                />
              ) : isPlaying ? (
                <Pause
                  size={18}
                  color={primaryForeground}
                  fill={primaryForeground}
                />
              ) : (
                <Play
                  size={18}
                  color={primaryForeground}
                  fill={primaryForeground}
                />
              )}
            </PressableScale>
            <PressableScale
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Skip to next song"
              onPress={handleSkipNext}
              containerClassName="h-11 w-11 items-center justify-center rounded-full"
            >
              <SkipForward size={18} color={foreground} />
            </PressableScale>
          </View>
        </View>
        <MiniPlayerProgress />
      </View>
    </View>
  );
}
