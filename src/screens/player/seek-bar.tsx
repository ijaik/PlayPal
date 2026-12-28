import { useCallback, useEffect, useState } from "react";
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
import { useProgressStore } from "@/stores/use-progress-store";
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
  const progressRatioSV = useSharedValue(0);
  useEffect(() => {
    const sync = (s: { currentTime: number; duration: number }) => {
      durationSV.set(s.duration);
      const denom = s.duration > 0 ? s.duration : 1;
      progressRatioSV.set(Math.min(1, Math.max(0, s.currentTime / denom)));
    };
    sync(useProgressStore.getState());
    return useProgressStore.subscribe(sync);
  }, [durationSV, progressRatioSV]);
  const clearDragState = useCallback(() => {
    setScrubSeconds(null);
  }, []);
  const commitSeek = useCallback(
    (ratio: number) => {
      setScrubSeconds(null);
      const d = useProgressStore.getState().duration;
      if (d <= 0) return;
      onSeek(ratio * d);
    },
    [onSeek],
  );
  const gesture = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      isDraggingSV.set(true);
      dragRatioSV.set(ratio);
      dragScaleSV.set(
        reduced ? 0 : withTiming(1, { duration: 140, easing: EASE_OUT }),
      );
      const d = durationSV.get();
      if (d > 0) {
        const sec = Math.round(ratio * d);
        if (sec !== lastScrubSecSV.get()) {
          lastScrubSecSV.set(sec);
          scheduleOnRN(setScrubSeconds, sec);
        }
      }
    },
    onUpdate: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      dragRatioSV.set(ratio);
      const d = durationSV.get();
      if (d > 0) {
        const sec = Math.round(ratio * d);
        if (sec !== lastScrubSecSV.get()) {
          lastScrubSecSV.set(sec);
          scheduleOnRN(setScrubSeconds, sec);
        }
      }
    },
    onDeactivate: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      isDraggingSV.set(false);
      lastScrubSecSV.set(-1);
      dragScaleSV.set(
        reduced ? 0 : withTiming(0, { duration: 140, easing: EASE_OUT }),
      );
      if (!e.canceled) {
        progressRatioSV.set(ratio);
        scheduleOnRN(commitSeek, ratio);
      } else scheduleOnRN(clearDragState);
    },
    onFinalize: () => {
      if (!isDraggingSV.get()) return;
      isDraggingSV.set(false);
      lastScrubSecSV.set(-1);
      dragScaleSV.set(
        reduced ? 0 : withTiming(0, { duration: 140, easing: EASE_OUT }),
      );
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
        { translateX: Math.max(0, Math.min(width - 16, ratio * width - 8)) },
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
            const delta = evt.nativeEvent.actionName === "increment" ? 10 : -10;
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
