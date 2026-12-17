import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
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
import { formatDuration } from "@/services/ytmusic/mappers";
import { useProgressStore } from "@/stores/use-progress-store";
type SeekBarProps = {
  onSeek: (seconds: number) => void;
};
export function SeekBar({ onSeek }: SeekBarProps) {
  const currentSec = useProgressStore((s) => Math.floor(s.currentTime));
  const duration = useProgressStore((s) => s.duration);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);
  const lastSecRef = useRef(-1);
  const widthSV = useSharedValue(1);
  const isDraggingSV = useSharedValue(false);
  const dragRatioSV = useSharedValue(0);
  const progressRatioSV = useSharedValue(0);
  useEffect(() => {
    const sync = (s: { currentTime: number; duration: number }) => {
      const denom = s.duration > 0 ? s.duration : 1;
      progressRatioSV.set(Math.min(1, Math.max(0, s.currentTime / denom)));
    };
    sync(useProgressStore.getState());
    return useProgressStore.subscribe(sync);
  }, [progressRatioSV]);
  const syncDragSecond = useCallback((ratio: number) => {
    const d = useProgressStore.getState().duration;
    const sec = Math.round(ratio * (d > 0 ? d : 1));
    if (sec !== lastSecRef.current) {
      lastSecRef.current = sec;
      setScrubSeconds(sec);
    }
  }, []);
  const clearDragState = useCallback(() => {
    lastSecRef.current = -1;
    setScrubSeconds(null);
  }, []);
  const commitSeek = useCallback(
    (ratio: number) => {
      lastSecRef.current = -1;
      setScrubSeconds(null);
      const d = useProgressStore.getState().duration;
      onSeek(ratio * (d > 0 ? d : 1));
    },
    [onSeek],
  );
  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      isDraggingSV.set(true);
      dragRatioSV.set(ratio);
      scheduleOnRN(syncDragSecond, ratio);
    },
    onUpdate: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      dragRatioSV.set(ratio);
      scheduleOnRN(syncDragSecond, ratio);
    },
    onDeactivate: (e) => {
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      isDraggingSV.set(false);
      if (!e.canceled) {
        progressRatioSV.set(ratio);
        scheduleOnRN(commitSeek, ratio);
      } else {
        scheduleOnRN(clearDragState);
      }
    },
    onFinalize: () => {
      isDraggingSV.set(false);
      scheduleOnRN(clearDragState);
    },
  });
  const tap = useTapGesture({
    onDeactivate: (e) => {
      if (e.canceled) return;
      const ratio = Math.min(1, Math.max(0, e.x / Math.max(1, widthSV.get())));
      progressRatioSV.set(ratio);
      scheduleOnRN(commitSeek, ratio);
    },
  });
  const gesture = useCompetingGestures(pan, tap);
  const fillStyle = useAnimatedStyle(() => {
    const ratio = isDraggingSV.get()
      ? dragRatioSV.get()
      : progressRatioSV.get();
    return {
      width: Math.max(0, ratio * widthSV.get()),
    };
  });
  const thumbStyle = useAnimatedStyle(() => {
    const width = widthSV.get();
    const ratio = isDraggingSV.get()
      ? dragRatioSV.get()
      : progressRatioSV.get();
    return {
      transform: [
        {
          translateX: Math.max(0, Math.min(width - 16, ratio * width - 8)),
        },
      ],
    };
  });
  const handleLayout = (e: LayoutChangeEvent) => {
    widthSV.set(Math.max(1, e.nativeEvent.layout.width));
  };
  const displayedTime = scrubSeconds ?? currentSec;
  return (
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
        const nextSec = Math.min(duration, Math.max(0, liveTime + delta));
        onSeek(nextSec);
      }}
      className="w-full"
    >
      <GestureDetector gesture={gesture}>
        <View onLayout={handleLayout} className="h-12 justify-center">
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-border">
            <Animated.View
              className="h-full rounded-full bg-primary"
              style={fillStyle}
            />
          </View>
          <Animated.View
            pointerEvents="none"
            className="absolute left-0 h-4 w-4 rounded-full bg-primary shadow"
            style={thumbStyle}
          />
        </View>
      </GestureDetector>
      <View className="flex-row items-center justify-between">
        <Text className="text-caption font-medium text-muted">
          {formatDuration(displayedTime)}
        </Text>
        <Text className="text-caption font-medium text-muted">
          {formatDuration(duration)}
        </Text>
      </View>
    </View>
  );
}
