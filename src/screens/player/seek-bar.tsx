import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { formatDuration } from '@/services/ytmusic/mappers';
import { useProgressStore } from '@/stores/use-progress-store';
type SeekBarProps = {
  onSeek: (seconds: number) => void;
  accentColor?: string;
};
export function SeekBar({ onSeek, accentColor }: SeekBarProps) {
  const currentTime = useProgressStore((s) => s.currentTime);
  const duration = useProgressStore((s) => s.duration);
  const safeDuration = duration > 0 ? duration : 1;
  const currentRatio = Math.min(1, Math.max(0, currentTime / safeDuration));
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);
  const lastSecRef = useRef(-1);
  const widthSV = useSharedValue(1);
  const isDraggingSV = useSharedValue(false);
  const dragRatioSV = useSharedValue(currentRatio);
  const progressRatioSV = useSharedValue(currentRatio);
  useEffect(() => {
    progressRatioSV.set(currentRatio);
  }, [currentRatio, progressRatioSV]);
  const syncDragSecond = useCallback(
    (ratio: number) => {
      const sec = Math.round(ratio * safeDuration);
      if (sec !== lastSecRef.current) {
        lastSecRef.current = sec;
        setScrubSeconds(sec);
      }
    },
    [safeDuration]
  );
  const clearDragState = useCallback(() => {
    lastSecRef.current = -1;
    setScrubSeconds(null);
  }, []);
  const commitSeek = useCallback(
    (ratio: number) => {
      lastSecRef.current = -1;
      setScrubSeconds(null);
      void Haptics.selectionAsync();
      onSeek(ratio * safeDuration);
    },
    [onSeek, safeDuration]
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
  const fillStyle = useAnimatedStyle(() => {
    const ratio = isDraggingSV.get() ? dragRatioSV.get() : progressRatioSV.get();
    return {
      width: Math.max(0, ratio * widthSV.get()),
    };
  });
  const thumbStyle = useAnimatedStyle(() => {
    const width = widthSV.get();
    const ratio = isDraggingSV.get() ? dragRatioSV.get() : progressRatioSV.get();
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
  const displayedTime = scrubSeconds ?? currentTime;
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
        { name: 'increment', label: 'Seek forward 10 seconds' },
        { name: 'decrement', label: 'Seek back 10 seconds' },
      ]}
      onAccessibilityAction={(evt) => {
        if (duration <= 0) return;
        const delta = evt.nativeEvent.actionName === 'increment' ? 10 : -10;
        const nextSec = Math.min(duration, Math.max(0, currentTime + delta));
        void Haptics.selectionAsync();
        onSeek(nextSec);
      }}
      className="w-full"
    >
      <GestureDetector gesture={pan}>
        <View onLayout={handleLayout} className="h-12 justify-center">
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <Animated.View
              className="h-full rounded-full bg-primary"
              style={[fillStyle, accentColor ? { backgroundColor: accentColor } : null]}
            />
          </View>
          <Animated.View
            pointerEvents="none"
            className="absolute left-0 h-4 w-4 rounded-full bg-primary shadow"
            style={[thumbStyle, accentColor ? { backgroundColor: accentColor } : null]}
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
