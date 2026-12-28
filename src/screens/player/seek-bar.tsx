import { useCallback, useState } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { EASE_OUT } from "@/lib/motion";
import { formatDuration } from "@/services/ytmusic/mappers";
import { useProgressRatioSharedValue } from "@/hooks/use-progress-ratio";
import { useProgressStore } from "@/stores/use-progress-store";
const SCRUB_SCALE_DURATION_MS = 140;
const ACCESSIBILITY_SEEK_STEP_SEC = 10;
const THUMB_SIZE_PX = 16;
function clampRatio(x: number, width: number): number {
  "worklet";
  return Math.min(1, Math.max(0, x / Math.max(1, width)));
}
export function SeekBar({ onSeek }: { onSeek: (seconds: number) => void }) {
  const currentSec = useProgressStore((s) => Math.floor(s.currentTime));
  const duration = useProgressStore((s) => s.duration);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);
  const [showRemaining, setShowRemaining] = useState(false);
  const reduced = useReducedMotion();
  const widthSV = useSharedValue(1);
  const durationSV = useSharedValue(duration);
  const lastScrubSecSV = useSharedValue(-1);
  const isDraggingSV = useSharedValue(false);
  const dragScaleSV = useSharedValue(0);
  const dragRatioSV = useSharedValue(0);
  const progressRatioSV = useProgressRatioSharedValue(durationSV);
  const clearDragState = useCallback(() => {
    setScrubSeconds(null);
  }, []);
  const commitSeek = useCallback(
    (ratio: number) => {
      setScrubSeconds(null);
      const currentDuration = useProgressStore.getState().duration;
      if (currentDuration <= 0) return;
      onSeek(ratio * currentDuration);
    },
    [onSeek],
  );
  const updateScrub = (x: number) => {
    "worklet";
    const ratio = clampRatio(x, widthSV.get());
    dragRatioSV.set(ratio);
    const total = durationSV.get();
    if (total > 0) {
      const sec = Math.round(ratio * total);
      if (sec !== lastScrubSecSV.get()) {
        lastScrubSecSV.set(sec);
        scheduleOnRN(setScrubSeconds, sec);
      }
    }
  };
  const endScrub = () => {
    "worklet";
    isDraggingSV.set(false);
    lastScrubSecSV.set(-1);
    dragScaleSV.set(
      reduced
        ? 0
        : withTiming(0, {
            duration: SCRUB_SCALE_DURATION_MS,
            easing: EASE_OUT,
          }),
    );
  };
  const gesture = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      isDraggingSV.set(true);
      dragScaleSV.set(
        reduced
          ? 0
          : withTiming(1, {
              duration: SCRUB_SCALE_DURATION_MS,
              easing: EASE_OUT,
            }),
      );
      updateScrub(e.x);
    },
    onUpdate: (e) => {
      updateScrub(e.x);
    },
    onDeactivate: (e) => {
      const ratio = clampRatio(e.x, widthSV.get());
      endScrub();
      if (!e.canceled) {
        progressRatioSV.set(ratio);
        scheduleOnRN(commitSeek, ratio);
      } else scheduleOnRN(clearDragState);
    },
    onFinalize: () => {
      if (!isDraggingSV.get()) return;
      endScrub();
      scheduleOnRN(clearDragState);
    },
  });
  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + dragScaleSV.get() * 0.5 }],
  }));
  const fillStyle = useAnimatedStyle(() => {
    const width = widthSV.get();
    const ratio = isDraggingSV.get()
      ? dragRatioSV.get()
      : progressRatioSV.get();
    return { transform: [{ translateX: (ratio - 1) * width }] };
  });
  const thumbStyle = useAnimatedStyle(() => {
    const width = widthSV.get();
    const dragging = isDraggingSV.get();
    const ratio = dragging ? dragRatioSV.get() : progressRatioSV.get();
    return {
      transform: [
        {
          translateX: Math.max(
            0,
            Math.min(width - THUMB_SIZE_PX, ratio * width - THUMB_SIZE_PX / 2),
          ),
        },
        { scale: 1 + dragScaleSV.get() * 0.35 },
      ],
    };
  });
  const handleLayout = (e: LayoutChangeEvent) => {
    widthSV.set(Math.max(1, e.nativeEvent.layout.width));
  };
  const displayedTime = scrubSeconds ?? currentSec;
  const remainingSec = Math.max(0, Math.floor(duration) - displayedTime);
  return (
    <View className="w-full">
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Playback position"
          accessibilityValue={{
            min: 0,
            max: Math.max(0, Math.round(duration)),
            now: Math.round(displayedTime),
            text: `${formatDuration(displayedTime)} of ${formatDuration(duration)}`,
          }}
          accessibilityActions={[
            { name: "increment", label: "Seek forward 10 seconds" },
            { name: "decrement", label: "Seek back 10 seconds" },
          ]}
          onAccessibilityAction={(evt) => {
            if (duration <= 0) return;
            const liveTime = useProgressStore.getState().currentTime;
            const delta =
              evt.nativeEvent.actionName === "increment"
                ? ACCESSIBILITY_SEEK_STEP_SEC
                : -ACCESSIBILITY_SEEK_STEP_SEC;
            onSeek(Math.min(duration, Math.max(0, liveTime + delta)));
          }}
          onLayout={handleLayout}
          className="h-12 justify-center"
        >
          <Animated.View
            style={trackStyle}
            className="h-1.5 w-full overflow-hidden rounded-full bg-border"
          >
            <Animated.View
              className="absolute bottom-0 left-0 right-0 top-0 rounded-full bg-primary"
              style={fillStyle}
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            className="absolute left-0 h-4 w-4 rounded-full bg-primary shadow"
            style={thumbStyle}
          />
        </View>
      </GestureDetector>
      <View className="flex-row items-center justify-between">
        <Text className="font-mono text-caption text-muted">
          {formatDuration(displayedTime)}
        </Text>
        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={
            showRemaining
              ? `Time remaining ${formatDuration(remainingSec)}. Tap to show total duration.`
              : `Total duration ${formatDuration(duration)}. Tap to show time remaining.`
          }
          onPress={() => setShowRemaining((prev) => !prev)}
        >
          <Text className="font-mono text-caption text-muted">
            {showRemaining
              ? `-${formatDuration(remainingSec)}`
              : formatDuration(duration)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
