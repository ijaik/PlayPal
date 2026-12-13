import * as Haptics from 'expo-haptics';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react-native';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  LinearTransition,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ExpoImage } from '@/components/ui/primitives';
import { useLayoutMetrics } from '@/hooks/use-layout-metrics';
import { cn } from '@/lib/cn';
import { useThemeTokens } from '@/theme/tokens';
import type { Track } from '@/types/music';
const ROW_HEIGHT = 64;
const ROW_LAYOUT = LinearTransition.duration(180);
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
function project(velocity: number, decelerationRate = 0.998): number {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}
type QueueListProps = {
  queue: Track[];
  queueIndex: number;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
};
export function QueueList({
  queue,
  queueIndex,
  onSelect,
  onRemove,
  onReorder,
}: QueueListProps) {
  const { fontScale } = useLayoutMetrics();
  const rowHeight = Math.round(ROW_HEIGHT * Math.min(Math.max(fontScale, 1), 1.6));
  const [isDragging, setIsDragging] = useState(false);
  const draggingIndexSV = useSharedValue(-1);
  const targetIndexSV = useSharedValue(-1);
  const dragYSV = useSharedValue(0);
  useLayoutEffect(() => {
    draggingIndexSV.set(-1);
    targetIndexSV.set(-1);
    dragYSV.set(0);
  }, [queue, draggingIndexSV, targetIndexSV, dragYSV]);
  const handleDragState = useCallback((active: boolean) => {
    setIsDragging(active);
  }, []);
  const handleCommitReorder = useCallback(
    (from: number, to: number) => {
      setIsDragging(false);
      onReorder(from, to);
    },
    [onReorder]
  );
  const counts = new Map<string, number>();
  return (
    <ScrollView
      className="flex-1"
      scrollEnabled={!isDragging}
      showsVerticalScrollIndicator={false}
      removeClippedSubviews={false}
      contentContainerClassName="pb-2"
    >
      {queue.map((item, index) => {
        const seen = counts.get(item.videoId) ?? 0;
        counts.set(item.videoId, seen + 1);
        return (
          <QueueRow
            key={`${item.videoId}#${seen}`}
            item={item}
            index={index}
            queueLength={queue.length}
            rowHeight={rowHeight}
            isCurrent={index === queueIndex}
            draggingIndexSV={draggingIndexSV}
            targetIndexSV={targetIndexSV}
            dragYSV={dragYSV}
            onSelect={onSelect}
            onRemove={onRemove}
            onReorder={handleCommitReorder}
            onDragStateChange={handleDragState}
          />
        );
      })}
    </ScrollView>
  );
}
type QueueRowProps = {
  item: Track;
  index: number;
  queueLength: number;
  rowHeight: number;
  isCurrent: boolean;
  draggingIndexSV: SharedValue<number>;
  targetIndexSV: SharedValue<number>;
  dragYSV: SharedValue<number>;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (from: number, to: number) => void;
  onDragStateChange: (active: boolean) => void;
};
function QueueRow({
  item,
  index,
  queueLength,
  rowHeight,
  isCurrent,
  draggingIndexSV,
  targetIndexSV,
  dragYSV,
  onSelect,
  onRemove,
  onReorder,
  onDragStateChange,
}: QueueRowProps) {
  const reducedMotion = useReducedMotion();
  const { muted, onMedia } = useThemeTokens();
  const swipeX = useSharedValue(0);
  const swipeContextX = useSharedValue(0);
  const rowWidthSV = useSharedValue(320);
  const triggerRemoveHaptic = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);
  const triggerDragStartHaptic = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);
  const triggerTickHaptic = useCallback(() => {
    void Haptics.selectionAsync();
  }, []);
  const dragPan = usePanGesture({
    enabled: queueLength > 1,
    activateAfterLongPress: 220,
    onActivate: () => {
      draggingIndexSV.set(index);
      targetIndexSV.set(index);
      dragYSV.set(0);
      scheduleOnRN(onDragStateChange, true);
      scheduleOnRN(triggerDragStartHaptic);
    },
    onUpdate: (e) => {
      const minY = -index * rowHeight;
      const maxY = (queueLength - 1 - index) * rowHeight;
      const clamped = Math.min(maxY, Math.max(minY, e.translationY));
      dragYSV.set(clamped);
      const nextTarget = Math.min(
        queueLength - 1,
        Math.max(0, Math.round(index + clamped / rowHeight))
      );
      if (nextTarget !== targetIndexSV.get()) {
        targetIndexSV.set(nextTarget);
        scheduleOnRN(triggerTickHaptic);
      }
    },
    onDeactivate: (e) => {
      const from = draggingIndexSV.get();
      const to = targetIndexSV.get();
      if (from < 0 || to < 0 || from === to || e.canceled) {
        dragYSV.set(
          withSpring(0, {
            duration: 240,
            dampingRatio: 1,
            velocity: e.velocityY,
            reduceMotion: ReduceMotion.System,
          })
        );
        draggingIndexSV.set(-1);
        targetIndexSV.set(-1);
        scheduleOnRN(onDragStateChange, false);
        return;
      }
      const destOffset = (to - from) * rowHeight;
      dragYSV.set(
        withTiming(
          destOffset,
          { duration: reducedMotion ? 0 : 150, easing: EASE_OUT },
          (finished) => {
            if (finished) {
              scheduleOnRN(onReorder, from, to);
            } else {
              draggingIndexSV.set(-1);
              targetIndexSV.set(-1);
              dragYSV.set(0);
              scheduleOnRN(onDragStateChange, false);
            }
          }
        )
      );
    },
    onFinalize: (e) => {
      if (e.canceled && draggingIndexSV.get() === index) {
        draggingIndexSV.set(-1);
        targetIndexSV.set(-1);
        dragYSV.set(0);
        scheduleOnRN(onDragStateChange, false);
      }
    },
  });
  const swipePan = usePanGesture({
    enabled: !isCurrent,
    activeOffsetX: [-14, 14],
    failOffsetY: [-10, 10],
    onActivate: () => {
      swipeContextX.set(swipeX.get());
    },
    onUpdate: (e) => {
      swipeX.set(Math.min(0, swipeContextX.get() + e.translationX));
    },
    onDeactivate: (e) => {
      const width = Math.max(240, rowWidthSV.get());
      const projected = swipeX.get() + project(e.velocityX);
      if (!e.canceled && (projected < -width * 0.35 || swipeX.get() < -width * 0.45)) {
        scheduleOnRN(triggerRemoveHaptic);
        swipeX.set(
          withTiming(
            -width,
            { duration: reducedMotion ? 0 : 180, easing: EASE_OUT },
            (finished) => {
              if (finished) {
                scheduleOnRN(onRemove, index);
              }
            }
          )
        );
      } else {
        swipeX.set(
          withSpring(0, {
            duration: 280,
            dampingRatio: 1,
            velocity: e.velocityX,
            reduceMotion: ReduceMotion.System,
          })
        );
      }
    },
  });
  const rowGesture = useCompetingGestures(dragPan, swipePan);
  const reorderStyle = useAnimatedStyle(() => {
    const dragging = draggingIndexSV.get();
    const target = targetIndexSV.get();
    if (dragging === index) {
      return {
        zIndex: 40,
        transform: [{ translateY: dragYSV.get() }, { scale: reducedMotion ? 1 : 1.02 }],
      };
    }
    let shift = 0;
    if (dragging >= 0 && target >= 0) {
      if (dragging < target && index > dragging && index <= target) {
        shift = -rowHeight;
      } else if (dragging > target && index >= target && index < dragging) {
        shift = rowHeight;
      }
    }
    return {
      zIndex: 0,
      transform: [
        {
          translateY:
            dragging >= 0
              ? withTiming(shift, { duration: reducedMotion ? 0 : 150, easing: EASE_OUT })
              : 0,
        },
        { scale: 1 },
      ],
    };
  }, [index, reducedMotion, rowHeight]);
  const swipeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: swipeX.get() }],
  }));
  const deleteBgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-swipeX.get(), [12, 72], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <Animated.View
      layout={ROW_LAYOUT}
      onLayout={(e) => {
        rowWidthSV.set(e.nativeEvent.layout.width);
      }}
      style={[reorderStyle, { height: rowHeight }]}
      className="justify-center overflow-hidden rounded-xl"
    >
      {!isCurrent ? (
        <Animated.View
          pointerEvents="none"
          style={deleteBgStyle}
          className="absolute inset-0 flex-row items-center justify-end gap-2 rounded-xl bg-danger/90 px-4"
        >
          <Text className="text-xs font-bold text-on-media">Remove</Text>
          <Trash2 size={17} color={onMedia} />
        </Animated.View>
      ) : null}
      <GestureDetector gesture={rowGesture}>
        <Animated.View style={[swipeStyle, { height: rowHeight }]} className="justify-center">
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              onSelect(index);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${item.title} by ${item.artistNames}`}
            accessibilityState={{ selected: isCurrent }}
            accessibilityActions={[
              ...(index > 0 ? [{ name: 'moveUp', label: 'Move up in queue' }] : []),
              ...(index < queueLength - 1
                ? [{ name: 'moveDown', label: 'Move down in queue' }]
                : []),
              ...(!isCurrent ? [{ name: 'dismiss', label: 'Remove from queue' }] : []),
            ]}
            onAccessibilityAction={(evt) => {
              if (evt.nativeEvent.actionName === 'moveUp' && index > 0) {
                onReorder(index, index - 1);
              } else if (evt.nativeEvent.actionName === 'moveDown' && index < queueLength - 1) {
                onReorder(index, index + 1);
              } else if (evt.nativeEvent.actionName === 'dismiss' && !isCurrent) {
                onRemove(index);
              }
            }}
            style={{ height: Math.max(48, rowHeight - 4) }}
            className={cn(
              'flex-row items-center gap-2.5 rounded-xl px-2.5',
              isCurrent
                ? 'bg-moment-soft/90'
                : 'bg-surface/95 active:bg-surface-elevated',
            )}
          >
            <ExpoImage
              source={{ uri: item.artworkThumbUrl || item.artworkUrl }}
              className="h-10 w-10 rounded-lg bg-surface-elevated"
              contentFit="cover"
            />
            <View className="flex-1 pr-1">
              <Text
                numberOfLines={1}
                className={cn(
                  'text-sm font-semibold',
                  isCurrent ? 'text-primary' : 'text-foreground',
                )}
              >
                {item.title}
              </Text>
              <Text numberOfLines={1} className="text-xs text-muted">
                {item.artistNames}
              </Text>
            </View>
            {queueLength > 1 ? (
              <View className="flex-row items-center gap-3">
                <Pressable
                  disabled={index === 0}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} up`}
                  accessibilityState={{ disabled: index === 0 }}
                  onPress={(e) => {
                    e.stopPropagation();
                    void Haptics.selectionAsync();
                    onReorder(index, index - 1);
                  }}
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full',
                    index === 0 ? 'opacity-25' : 'active:bg-surface-elevated',
                  )}
                >
                  <ArrowUp size={15} color={muted} />
                </Pressable>
                <Pressable
                  disabled={index === queueLength - 1}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} down`}
                  accessibilityState={{ disabled: index === queueLength - 1 }}
                  onPress={(e) => {
                    e.stopPropagation();
                    void Haptics.selectionAsync();
                    onReorder(index, index + 1);
                  }}
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full',
                    index === queueLength - 1 ? 'opacity-25' : 'active:bg-surface-elevated',
                  )}
                >
                  <ArrowDown size={15} color={muted} />
                </Pressable>
                <View className="h-10 w-6 items-center justify-center opacity-60">
                  <GripVertical size={15} color={muted} />
                </View>
              </View>
            ) : null}
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
