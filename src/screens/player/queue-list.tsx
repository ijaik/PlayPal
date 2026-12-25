import { FlashList } from "@shopify/flash-list";
import { GripVertical, MoreVertical, Play, Trash2 } from "lucide-react-native";
import {
  createContext,
  memo,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { Pressable, Text, View, type ScrollViewProps } from "react-native";
import {
  GestureDetector,
  ScrollView as GHScrollView,
  useCompetingGestures,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
  withSpring,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { EqualizerBars } from "@/components/ui/equalizer-bars";
import { FadeEdgeMask } from "@/components/ui/fade-edge-mask";
import { ExpoImage } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { EASE_OUT, project } from "@/lib/motion";
import {
  computeEdgeAutoScrollDelta,
  computeTargetQueueIndex,
} from "@/services/audio/queue-utils";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
const ROW_HEIGHT = 64;
const LIST_BOTTOM_PADDING = 8;
type QueueScrollContextValue = {
  animatedScrollRef: AnimatedRef<any>;
};
const QueueScrollContext = createContext<QueueScrollContextValue | null>(null);
function QueueScrollView({
  ref: forwardedRef,
  ...props
}: ScrollViewProps & { ref?: Ref<any> }) {
  const ctx = use(QueueScrollContext);
  const combinedRef = useCallback(
    (node: any) => {
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
      if (ctx) ctx.animatedScrollRef(node);
    },
    [forwardedRef, ctx],
  );
  return <GHScrollView {...props} ref={combinedRef} />;
}
QueueScrollView.displayName = "QueueScrollView";
type QueueListProps = {
  queue: Track[];
  queueIndex: number;
  isPlaying?: boolean;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onMorePress: (track: Track, index: number) => void;
};
type QueueRowContentProps = {
  item: Track;
  isCurrent: boolean;
  isPlaying?: boolean;
  canDrag: boolean;
  mutedColor: string;
  foregroundColor: string;
  onMediaColor: string;
  isGhost?: boolean;
  onPress?: () => void;
  onMorePress?: () => void;
  rowHeight: number;
  index?: number;
  queueLength?: number;
  onRemove?: (index: number) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
};
function QueueRowCard({
  item,
  isCurrent,
  isPlaying = false,
  canDrag,
  mutedColor,
  foregroundColor,
  onMediaColor,
  isGhost = false,
  onPress,
  onMorePress,
  rowHeight,
  index = 0,
  queueLength = 1,
  onRemove,
  onReorder,
}: QueueRowContentProps) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title} by ${item.artistNames}`}
      accessibilityState={{ selected: isCurrent }}
      accessibilityActions={
        onReorder && onRemove
          ? [
              ...(index > 0
                ? [{ name: "moveUp", label: "Move up in queue" }]
                : []),
              ...(index < queueLength - 1
                ? [{ name: "moveDown", label: "Move down in queue" }]
                : []),
              ...(!isCurrent
                ? [{ name: "dismiss", label: "Remove from queue" }]
                : []),
            ]
          : undefined
      }
      onAccessibilityAction={
        onReorder && onRemove
          ? (evt) => {
              if (evt.nativeEvent.actionName === "moveUp" && index > 0) {
                onReorder(index, index - 1);
              } else if (
                evt.nativeEvent.actionName === "moveDown" &&
                index < queueLength - 1
              ) {
                onReorder(index, index + 1);
              } else if (
                evt.nativeEvent.actionName === "dismiss" &&
                !isCurrent
              ) {
                onRemove(index);
              }
            }
          : undefined
      }
      style={{ height: Math.max(48, rowHeight - 4) }}
      className={cn(
        "flex-row items-center gap-2.5 rounded-xl px-2.5",
        isGhost
          ? "border border-primary bg-surface-elevated shadow-lg"
          : isCurrent
            ? "border border-border-strong bg-moment-soft"
            : "border border-border bg-surface active:bg-surface-elevated",
      )}
    >
      <View className="relative h-10 w-10 overflow-hidden rounded-lg bg-surface-elevated">
        <ExpoImage
          source={{ uri: item.artworkThumbUrl || item.artworkUrl }}
          recyclingKey={item.videoId}
          className="h-full w-full"
          contentFit="cover"
        />
        {isCurrent ? (
          <View className="absolute inset-0 items-center justify-center bg-scrim">
            {isPlaying ? (
              <EqualizerBars playing color={onMediaColor} height={12} />
            ) : (
              <Play size={12} color={onMediaColor} fill={onMediaColor} />
            )}
          </View>
        ) : null}
      </View>
      <View className="flex-1 pr-1">
        <Text
          numberOfLines={1}
          className={cn(
            "text-sm font-semibold",
            isCurrent ? "text-primary" : "text-foreground",
          )}
        >
          {item.title}
        </Text>
        <Text numberOfLines={1} className="text-xs font-medium text-muted">
          {item.artistNames}
        </Text>
      </View>
      <View className="flex-row items-center gap-1">
        {canDrag ? (
          <View className="h-10 w-6 items-center justify-center opacity-55">
            <GripVertical size={15} color={mutedColor} />
          </View>
        ) : null}
        <Pressable
          disabled={!onMorePress}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${item.title}`}
          onPress={(e) => {
            e.stopPropagation();
            onMorePress?.();
          }}
          className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-elevated"
        >
          <MoreVertical size={16} color={foregroundColor} />
        </Pressable>
      </View>
    </Pressable>
  );
}
export function QueueList({
  queue,
  queueIndex,
  isPlaying = false,
  onSelect,
  onRemove,
  onReorder,
  onMorePress,
}: QueueListProps) {
  const { fontScale } = useLayoutMetrics();
  const reducedMotion = useReducedMotion();
  const { secondary, foreground, onMedia, onPrimary, background } =
    useThemeTokens();
  const rowHeight = Math.round(
    ROW_HEIGHT * Math.min(Math.max(fontScale, 1), 1.6),
  );
  const [dragState, setDragState] = useState<{
    track: Track;
    index: number;
    queue: Track[];
  } | null>(null);
  const [swipedRow, setSwipedRow] = useState<{
    index: number;
    queue: Track[];
  } | null>(null);
  const [scrollLockedQueue, setScrollLockedQueue] = useState<Track[] | null>(
    null,
  );
  const activeDrag = dragState?.queue === queue ? dragState : null;
  const swipedRowIndex = swipedRow?.queue === queue ? swipedRow.index : -1;
  const scrollLocked = scrollLockedQueue === queue;
  const animatedScrollRef = useAnimatedRef<any>();
  const listHeightSV = useSharedValue(0);
  const listWidthSV = useSharedValue(320);
  const scrollYSV = useSharedValue(0);
  useScrollOffset(animatedScrollRef, scrollYSV);
  const autoScrollEnabledSV = useSharedValue(false);
  const draggingIndexSV = useSharedValue(-1);
  const targetIndexSV = useSharedValue(-1);
  const dragViewportYSV = useSharedValue(0);
  const fingerYSV = useSharedValue(0);
  const grabOffsetYSV = useSharedValue(0);
  const swipedIndexSV = useSharedValue(-1);
  const swipeCandidateSV = useSharedValue(-1);
  const swipeXSV = useSharedValue(0);
  const swipeStartXSV = useSharedValue(0);
  const queueRef = useRef(queue);
  const rowKeys = useMemo(() => {
    const counts = new Map<string, number>();
    return queue.map((item) => {
      const seen = counts.get(item.videoId) ?? 0;
      counts.set(item.videoId, seen + 1);
      return `${item.videoId}#${seen}`;
    });
  }, [queue]);
  const autoScrollFrameCallback = useFrameCallback((frameInfo) => {
    "worklet";
    const dragging = draggingIndexSV.get();
    if (!autoScrollEnabledSV.get() || dragging < 0 || queue.length <= 1) return;
    const listH = listHeightSV.get();
    const maxScroll = Math.max(
      0,
      queue.length * rowHeight + LIST_BOTTOM_PADDING - listH,
    );
    if (maxScroll <= 0) return;
    const dtSec = (frameInfo.timeSincePreviousFrame ?? 16) / 1000;
    const currentScroll = scrollYSV.get();
    const delta = computeEdgeAutoScrollDelta(
      fingerYSV.get(),
      listH,
      currentScroll,
      maxScroll,
      dtSec,
    );
    if (Math.abs(delta) < 0.2) return;
    const nextScroll = Math.min(maxScroll, Math.max(0, currentScroll + delta));
    scrollYSV.set(nextScroll);
    scrollTo(animatedScrollRef, 0, nextScroll, false);
    const nextTarget = computeTargetQueueIndex(
      nextScroll,
      dragViewportYSV.get(),
      rowHeight,
      queue.length,
    );
    if (nextTarget !== targetIndexSV.get()) targetIndexSV.set(nextTarget);
  }, false);
  const stopAutoScroll = useCallback(() => {
    autoScrollEnabledSV.set(false);
    autoScrollFrameCallback.setActive(false);
  }, [autoScrollEnabledSV, autoScrollFrameCallback]);
  const beginDragUI = useCallback(
    (index: number) => {
      const currentQueue = queueRef.current;
      const track = currentQueue[index];
      if (!track) return;
      autoScrollEnabledSV.set(true);
      setScrollLockedQueue(currentQueue);
      setDragState({ track, index, queue: currentQueue });
      autoScrollFrameCallback.setActive(true);
    },
    [autoScrollEnabledSV, autoScrollFrameCallback],
  );
  const cancelDragUI = useCallback(() => {
    stopAutoScroll();
    draggingIndexSV.set(-1);
    targetIndexSV.set(-1);
    dragViewportYSV.set(0);
    setDragState(null);
    setScrollLockedQueue(null);
  }, [stopAutoScroll, draggingIndexSV, targetIndexSV, dragViewportYSV]);
  const commitDragUI = useCallback(
    (from: number, to: number) => {
      stopAutoScroll();
      draggingIndexSV.set(-1);
      targetIndexSV.set(-1);
      dragViewportYSV.set(0);
      setDragState(null);
      setScrollLockedQueue(null);
      onReorder(from, to);
    },
    [
      stopAutoScroll,
      draggingIndexSV,
      targetIndexSV,
      dragViewportYSV,
      onReorder,
    ],
  );
  const beginSwipeUI = useCallback((index: number) => {
    const currentQueue = queueRef.current;
    setScrollLockedQueue(currentQueue);
    setSwipedRow({ index, queue: currentQueue });
  }, []);
  const endSwipeUI = useCallback(() => {
    swipedIndexSV.set(-1);
    swipeCandidateSV.set(-1);
    setSwipedRow(null);
    setScrollLockedQueue(null);
  }, [swipedIndexSV, swipeCandidateSV]);
  const commitRemoveUI = useCallback(
    (index: number) => {
      swipedIndexSV.set(-1);
      swipeCandidateSV.set(-1);
      setSwipedRow(null);
      setScrollLockedQueue(null);
      onRemove(index);
    },
    [swipedIndexSV, swipeCandidateSV, onRemove],
  );
  useLayoutEffect(() => {
    queueRef.current = queue;
    stopAutoScroll();
    cancelAnimation(dragViewportYSV);
    cancelAnimation(swipeXSV);
    draggingIndexSV.set(-1);
    targetIndexSV.set(-1);
    dragViewportYSV.set(0);
    swipedIndexSV.set(-1);
    swipeCandidateSV.set(-1);
    swipeXSV.set(0);
  }, [
    queue,
    stopAutoScroll,
    draggingIndexSV,
    targetIndexSV,
    dragViewportYSV,
    swipedIndexSV,
    swipeCandidateSV,
    swipeXSV,
  ]);
  useEffect(() => {
    return () => stopAutoScroll();
  }, [stopAutoScroll]);
  const dragPan = usePanGesture({
    enabled: queue.length > 1,
    maxPointers: 1,
    activateAfterLongPress: 220,
    failOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onActivate: (e) => {
      const clampedY = Math.min(
        Math.max(0, e.y),
        Math.max(0, listHeightSV.get()),
      );
      const contentY = scrollYSV.get() + clampedY;
      const fromIndex = Math.min(
        queue.length - 1,
        Math.max(0, Math.floor(contentY / rowHeight)),
      );
      const grabOffset = Math.min(
        rowHeight,
        Math.max(0, contentY - fromIndex * rowHeight),
      );
      const maxViewportY = Math.max(0, listHeightSV.get() - rowHeight);
      draggingIndexSV.set(fromIndex);
      targetIndexSV.set(fromIndex);
      grabOffsetYSV.set(grabOffset);
      fingerYSV.set(clampedY);
      autoScrollEnabledSV.set(true);
      dragViewportYSV.set(
        Math.min(maxViewportY, Math.max(0, clampedY - grabOffset)),
      );
      scheduleOnRN(beginDragUI, fromIndex);
    },
    onUpdate: (e) => {
      if (draggingIndexSV.get() < 0) return;
      const listH = listHeightSV.get();
      const clampedY = Math.min(Math.max(0, e.y), Math.max(0, listH));
      const maxViewportY = Math.max(0, listH - rowHeight);
      const nextViewportY = Math.min(
        maxViewportY,
        Math.max(0, clampedY - grabOffsetYSV.get()),
      );
      fingerYSV.set(clampedY);
      dragViewportYSV.set(nextViewportY);
      const nextTarget = computeTargetQueueIndex(
        scrollYSV.get(),
        nextViewportY,
        rowHeight,
        queue.length,
      );
      if (nextTarget !== targetIndexSV.get()) targetIndexSV.set(nextTarget);
    },
    onDeactivate: (e) => {
      const from = draggingIndexSV.get();
      const to = targetIndexSV.get();
      if (from < 0) {
        scheduleOnRN(cancelDragUI);
        return;
      }
      autoScrollEnabledSV.set(false);
      scheduleOnRN(stopAutoScroll);
      const destIndex = from === to || to < 0 || e.canceled ? from : to;
      const destViewportY = destIndex * rowHeight - scrollYSV.get();
      dragViewportYSV.set(
        withTiming(
          destViewportY,
          { duration: reducedMotion ? 0 : 150, easing: EASE_OUT },
          (finished) => {
            if (
              finished &&
              from !== destIndex &&
              !e.canceled &&
              draggingIndexSV.get() === from
            ) {
              scheduleOnRN(commitDragUI, from, destIndex);
            } else if (draggingIndexSV.get() === from) {
              scheduleOnRN(cancelDragUI);
            }
          },
        ),
      );
    },
  });
  const swipePan = usePanGesture({
    enabled: queue.length > 0,
    maxPointers: 1,
    activeOffsetX: -14,
    failOffsetX: 14,
    failOffsetY: [-10, 10],
    onBegin: (e) => {
      if (draggingIndexSV.get() >= 0) {
        swipeCandidateSV.set(-1);
        return;
      }
      const contentY = scrollYSV.get() + e.y;
      const idx = Math.floor(contentY / rowHeight);
      if (
        idx >= 0 &&
        idx < queue.length &&
        idx !== queueIndex &&
        contentY < queue.length * rowHeight
      ) {
        swipeCandidateSV.set(idx);
      } else {
        swipeCandidateSV.set(-1);
      }
    },
    onActivate: () => {
      const idx = swipeCandidateSV.get();
      if (idx < 0 || idx === queueIndex || draggingIndexSV.get() >= 0) return;
      const sameRow = swipedIndexSV.get() === idx;
      cancelAnimation(swipeXSV);
      swipeStartXSV.set(sameRow ? swipeXSV.get() : 0);
      swipedIndexSV.set(idx);
      if (!sameRow) swipeXSV.set(0);
      scheduleOnRN(beginSwipeUI, idx);
    },
    onUpdate: (e) => {
      if (swipedIndexSV.get() < 0) return;
      swipeXSV.set(Math.min(0, swipeStartXSV.get() + e.translationX));
    },
    onDeactivate: (e) => {
      const idx = swipedIndexSV.get();
      if (idx < 0) return;
      const width = Math.max(240, listWidthSV.get());
      const projected = swipeXSV.get() + project(e.velocityX);
      if (
        !e.canceled &&
        (projected < -width * 0.35 || swipeXSV.get() < -width * 0.45)
      ) {
        swipeXSV.set(
          withTiming(
            -width,
            { duration: reducedMotion ? 0 : 180, easing: EASE_OUT },
            (finished) => {
              if (finished && swipedIndexSV.get() === idx) {
                scheduleOnRN(commitRemoveUI, idx);
              } else if (swipedIndexSV.get() === idx) {
                scheduleOnRN(endSwipeUI);
              }
            },
          ),
        );
      } else {
        swipeXSV.set(
          withSpring(
            0,
            {
              duration: 280,
              dampingRatio: 1,
              velocity: e.velocityX,
              reduceMotion: ReduceMotion.System,
            },
            (finished) => {
              if (finished && swipedIndexSV.get() === idx)
                scheduleOnRN(endSwipeUI);
            },
          ),
        );
      }
    },
  });
  const listGesture = useCompetingGestures(dragPan, swipePan);
  const scrollCtx = useMemo<QueueScrollContextValue>(
    () => ({ animatedScrollRef }),
    [animatedScrollRef],
  );
  const ghostStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: dragViewportYSV.get() },
      { scale: reducedMotion ? 1 : 1.02 },
    ],
  }));
  const listExtraData = useMemo(
    () => ({ queue, queueIndex, swipedRowIndex, isPlaying }),
    [queue, queueIndex, swipedRowIndex, isPlaying],
  );
  const keyExtractor = useCallback(
    (_: Track, idx: number) => rowKeys[idx] ?? String(idx),
    [rowKeys],
  );
  const renderQueueItem = useCallback(
    ({ item, index }: { item: Track; index: number }) => (
      <QueueRow
        item={item}
        index={index}
        queueLength={queue.length}
        rowHeight={rowHeight}
        isCurrent={index === queueIndex}
        playing={index === queueIndex && isPlaying}
        isSwiping={swipedRowIndex === index}
        mutedColor={secondary}
        foregroundColor={foreground}
        onMediaColor={onMedia}
        onPrimaryColor={onPrimary}
        draggingIndexSV={draggingIndexSV}
        targetIndexSV={targetIndexSV}
        swipedIndexSV={swipedIndexSV}
        swipeXSV={swipeXSV}
        reducedMotion={reducedMotion}
        onSelect={onSelect}
        onRemove={onRemove}
        onReorder={onReorder}
        onMorePress={onMorePress}
      />
    ),
    [
      queue.length,
      rowHeight,
      queueIndex,
      isPlaying,
      swipedRowIndex,
      secondary,
      foreground,
      onMedia,
      onPrimary,
      draggingIndexSV,
      targetIndexSV,
      swipedIndexSV,
      swipeXSV,
      reducedMotion,
      onSelect,
      onRemove,
      onReorder,
      onMorePress,
    ],
  );
  return (
    <QueueScrollContext value={scrollCtx}>
      <GestureDetector gesture={listGesture}>
        <View
          className="relative flex-1"
          onLayout={(e) => {
            listHeightSV.set(e.nativeEvent.layout.height);
            listWidthSV.set(e.nativeEvent.layout.width);
          }}
        >
          <FadeEdgeMask edge="top" color={background} height={14} />
          <FlashList
            data={queue}
            extraData={listExtraData}
            keyExtractor={keyExtractor}
            drawDistance={Math.max(rowHeight * 12, 768)}
            maintainVisibleContentPosition={{ disabled: true }}
            scrollEnabled={!scrollLocked}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            renderScrollComponent={QueueScrollView}
            contentContainerStyle={{
              paddingTop: 4,
              paddingBottom: LIST_BOTTOM_PADDING + 12,
            }}
            renderItem={renderQueueItem}
          />
          <FadeEdgeMask edge="bottom" color={background} height={22} />
          {activeDrag ? (
            <Animated.View
              pointerEvents="none"
              style={[{ height: rowHeight }, ghostStyle]}
              className="absolute left-0 right-0 top-0 z-50 justify-center overflow-hidden rounded-xl"
            >
              <QueueRowCard
                item={activeDrag.track}
                isCurrent={activeDrag.index === queueIndex}
                isPlaying={isPlaying}
                canDrag={queue.length > 1}
                mutedColor={secondary}
                foregroundColor={foreground}
                onMediaColor={onMedia}
                rowHeight={rowHeight}
                isGhost
              />
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
    </QueueScrollContext>
  );
}
type QueueRowProps = {
  item: Track;
  index: number;
  queueLength: number;
  rowHeight: number;
  isCurrent: boolean;
  playing: boolean;
  isSwiping: boolean;
  mutedColor: string;
  foregroundColor: string;
  onMediaColor: string;
  onPrimaryColor: string;
  draggingIndexSV: SharedValue<number>;
  targetIndexSV: SharedValue<number>;
  swipedIndexSV: SharedValue<number>;
  swipeXSV: SharedValue<number>;
  reducedMotion: boolean;
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (from: number, to: number) => void;
  onMorePress: (track: Track, index: number) => void;
};
const QueueRow = memo(function QueueRow({
  item,
  index,
  queueLength,
  rowHeight,
  isCurrent,
  playing,
  isSwiping,
  mutedColor,
  foregroundColor,
  onMediaColor,
  onPrimaryColor,
  draggingIndexSV,
  targetIndexSV,
  swipedIndexSV,
  swipeXSV,
  reducedMotion,
  onSelect,
  onRemove,
  onReorder,
  onMorePress,
}: QueueRowProps) {
  const shiftAnimSV = useSharedValue(0);
  const targetShiftSV = useDerivedValue(() => {
    const dragging = draggingIndexSV.get();
    const target = targetIndexSV.get();
    if (dragging < 0 || target < 0 || dragging === index) return 0;
    if (dragging < target && index > dragging && index <= target)
      return -rowHeight;
    if (dragging > target && index >= target && index < dragging)
      return rowHeight;
    return 0;
  });
  useAnimatedReaction(
    () => ({ shift: targetShiftSV.get(), active: draggingIndexSV.get() >= 0 }),
    (next, prev) => {
      if (prev && next.shift === prev.shift && next.active === prev.active)
        return;
      shiftAnimSV.set(
        !next.active || reducedMotion
          ? next.shift
          : withTiming(next.shift, { duration: 140, easing: EASE_OUT }),
      );
    },
  );
  const shiftStyle = useAnimatedStyle(() => ({
    opacity: draggingIndexSV.get() === index ? 0 : 1,
    transform: [{ translateY: shiftAnimSV.get() }],
  }));
  const swipeStyle = useAnimatedStyle(() => {
    const translateX = swipedIndexSV.get() === index ? swipeXSV.get() : 0;
    return {
      transform: [{ translateX }],
    };
  });
  const deleteBgStyle = useAnimatedStyle(() => ({
    opacity:
      swipedIndexSV.get() === index
        ? interpolate(-swipeXSV.get(), [12, 72], [0, 1], Extrapolation.CLAMP)
        : 0,
  }));
  const cardHeight = Math.max(48, rowHeight - 4);
  return (
    <Animated.View
      style={[shiftStyle, { height: rowHeight }]}
      className="justify-center"
    >
      <View
        style={{ height: cardHeight }}
        className="justify-center overflow-hidden rounded-xl"
      >
        {isSwiping ? (
          <Animated.View
            pointerEvents="none"
            style={deleteBgStyle}
            className="absolute inset-0 flex-row items-center justify-end gap-2 rounded-xl bg-danger/90 px-4"
          >
            <Text className="text-xs font-bold text-primary-foreground">
              Remove
            </Text>
            <Trash2 size={17} color={onPrimaryColor} />
          </Animated.View>
        ) : null}
        <Animated.View
          style={[swipeStyle, { height: cardHeight }]}
          className="justify-center"
        >
          <QueueRowCard
            item={item}
            isCurrent={isCurrent}
            isPlaying={playing}
            canDrag={queueLength > 1}
            mutedColor={mutedColor}
            foregroundColor={foregroundColor}
            onMediaColor={onMediaColor}
            rowHeight={rowHeight}
            index={index}
            queueLength={queueLength}
            onRemove={onRemove}
            onReorder={onReorder}
            onPress={() => {
              onSelect(index);
            }}
            onMorePress={() => {
              onMorePress(item, index);
            }}
          />
        </Animated.View>
      </View>
    </Animated.View>
  );
});
