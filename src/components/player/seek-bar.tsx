import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { PanResponder, Text, View, type LayoutChangeEvent } from 'react-native';

import { formatDuration } from '@/services/ytmusic/mappers';

type SeekBarProps = {
  currentTime: number;
  duration: number;
  onSeek: (seconds: number) => void;
  accentColor?: string;
};

export function SeekBar({ currentTime, duration, onSeek, accentColor }: SeekBarProps) {
  const [barWidth, setBarWidth] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState(0);

  const safeDuration = duration > 0 ? duration : 1;
  const currentRatio = Math.min(1, Math.max(0, currentTime / safeDuration));
  const displayedRatio = isDragging ? dragRatio : currentRatio;
  const displayedTime = isDragging ? dragRatio * safeDuration : currentTime;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const x = evt.nativeEvent.locationX;
          const ratio = Math.min(1, Math.max(0, x / Math.max(1, barWidth)));
          setIsDragging(true);
          setDragRatio(ratio);
        },
        onPanResponderMove: (evt) => {
          const x = evt.nativeEvent.locationX;
          const ratio = Math.min(1, Math.max(0, x / Math.max(1, barWidth)));
          setDragRatio(ratio);
        },
        onPanResponderRelease: (evt) => {
          const x = evt.nativeEvent.locationX;
          const ratio = Math.min(1, Math.max(0, x / Math.max(1, barWidth)));
          setIsDragging(false);
          void Haptics.selectionAsync();
          onSeek(ratio * safeDuration);
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
        },
      }),
    [barWidth, onSeek, safeDuration]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    setBarWidth(Math.max(1, e.nativeEvent.layout.width));
  };

  return (
    <View className="w-full">
      <View
        onLayout={handleLayout}
        {...panResponder.panHandlers}
        className="h-9 justify-center"
      >
        <View className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
          <View
            className="h-full rounded-full bg-primary"
            style={{
              width: `${Math.round(displayedRatio * 1000) / 10}%`,
              ...(accentColor ? { backgroundColor: accentColor } : null),
            }}
          />
        </View>
        <View
          pointerEvents="none"
          className="absolute h-4 w-4 -translate-x-2 rounded-full bg-primary shadow"
          style={{
            left: `${Math.round(displayedRatio * 1000) / 10}%`,
            ...(accentColor ? { backgroundColor: accentColor } : null),
          }}
        />
      </View>

      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-medium text-muted">
          {formatDuration(displayedTime)}
        </Text>
        <Text className="text-[11px] font-medium text-muted">
          {formatDuration(duration)}
        </Text>
      </View>
    </View>
  );
}
