import { router } from "expo-router";
import {
  CheckCircle2,
  ChevronDown,
  Disc3,
  Download,
  Gauge,
  Heart,
  ListMusic,
  Mic2,
  MoreVertical,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  WifiOff,
  X,
} from "lucide-react-native";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  BackHandler,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useShallow } from "zustand/react/shallow";
import {
  type QueueSheetContext,
  TrackActionSheet,
} from "@/components/media/track-action-sheet";
import { PlayPalLogo } from "@/components/ui/playpal-logo";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ExpoImage, SafeArea } from "@/components/ui/primitives";
import {
  RadioOptionSheet,
  type RadioOption,
} from "@/components/ui/radio-option-sheet";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { formatTrackCount } from "@/lib/format";
import { goBackOrHome } from "@/lib/navigation";
import {
  EASE_OUT,
  project,
  rubberband,
  SPRING_SHEET,
  SPRING_SNAP,
} from "@/lib/motion";
import { computePlayerArtworkSize } from "@/screens/player/artwork-layout";
import { LyricsPane } from "@/screens/player/lyrics-pane";
import { QueueList } from "@/screens/player/queue-list";
import { SeekBar } from "@/screens/player/seek-bar";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { RepeatMode, Track } from "@/types/music";
type PlayerViewMode = "artwork" | "lyrics" | "queue";
type SidePaneMode = "lyrics" | "queue";
const PLAYER_TABS = [
  { key: "artwork" as const, label: "Player", Icon: Disc3 },
  { key: "lyrics" as const, label: "Lyrics", Icon: Mic2 },
  { key: "queue" as const, label: "Queue", Icon: ListMusic },
];
const SIDE_TABS = [
  { key: "lyrics" as const, label: "Lyrics", Icon: Mic2 },
  { key: "queue" as const, label: "Queue", Icon: ListMusic },
];
const SLEEP_OPTIONS: readonly RadioOption<number | null>[] = [
  { key: "off", label: "Off", value: null },
  { key: "15", label: "15 minutes", value: 15 },
  { key: "30", label: "30 minutes", value: 30 },
  { key: "45", label: "45 minutes", value: 45 },
  { key: "60", label: "60 minutes", value: 60 },
];
const SPEED_OPTIONS: readonly RadioOption<number>[] = [
  0.5, 0.75, 1, 1.25, 1.5, 2,
].map((rate) => ({
  key: String(rate),
  label: rate === 1 ? "1x (Normal)" : `${rate}x`,
  value: rate,
}));
function ConnectedLyricsPane({
  active,
  onSeek,
}: {
  active: boolean;
  onSeek: (sec: number) => void;
}) {
  const lyrics = usePlayerStore((s) => s.lyrics);
  const loading = usePlayerStore((s) => s.lyricsLoading);
  return (
    <LyricsPane
      lyrics={lyrics}
      loading={loading}
      active={active}
      onSeek={onSeek}
    />
  );
}
function ConnectedQueueList({
  onSelect,
  onRemove,
  onReorder,
  onMorePress,
}: {
  onSelect: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onMorePress: (track: Track, index: number) => void;
}) {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  return (
    <QueueList
      queue={queue}
      queueIndex={queueIndex}
      isPlaying={isPlaying}
      onSelect={onSelect}
      onRemove={onRemove}
      onReorder={onReorder}
      onMorePress={onMorePress}
    />
  );
}
function DownloadTrackButton({
  track,
  onError,
}: {
  track: Track;
  onError: (err: { videoId: string; message: string } | null) => void;
}) {
  const isDownloaded = useLibraryStore((s) =>
    s.downloadedIds.has(track.videoId),
  );
  const isDownloading = useLibraryStore((s) =>
    s.downloadingIds.has(track.videoId),
  );
  const startDownload = useLibraryStore((s) => s.startDownload);
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  const disabled = isDownloaded || isDownloading;
  return (
    <PressableScale
      disabled={disabled}
      onPress={() => {
        onError(null);
        showToast({ message: "Downloading for offline...", tone: "info" });
        void startDownload(track).then((result) => {
          if (result.ok && !result.skipped)
            showToast({ message: "Downloaded for offline", tone: "success" });
          else if (result.error)
            onError({ videoId: track.videoId, message: result.error });
        });
      }}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={
        isDownloaded
          ? "Downloaded for offline playback"
          : isDownloading
            ? "Downloading for offline playback"
            : "Download for offline playback"
      }
      accessibilityState={{
        disabled,
        selected: isDownloaded,
        busy: isDownloading,
      }}
      containerClassName="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
    >
      {isDownloaded ? (
        <CheckCircle2 size={20} color={tokens.success} />
      ) : isDownloading ? (
        <ActivityIndicator size="small" colorClassName="accent-primary" />
      ) : (
        <Download size={19} color={tokens.foreground} />
      )}
    </PressableScale>
  );
}
function PlayerControlsBar({
  compactVertical,
  isPlaying,
  isResolving,
  isBuffering,
  shuffle,
  repeatMode,
  playbackRate,
  onToggleShuffle,
  onPrev,
  onTogglePlayPause,
  onNext,
  onCycleRepeat,
  onOpenSpeed,
  onRefreshRadio,
}: {
  compactVertical: boolean;
  isPlaying: boolean;
  isResolving: boolean;
  isBuffering: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackRate: number;
  onToggleShuffle: () => void;
  onPrev: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onCycleRepeat: () => void;
  onOpenSpeed: () => void;
  onRefreshRadio: () => void;
}) {
  const tokens = useThemeTokens();
  return (
    <>
      <View className="flex-row items-center justify-between px-1">
        <PressableScale
          hitSlop={8}
          onPress={onToggleShuffle}
          accessibilityRole="button"
          accessibilityLabel="Shuffle queue"
          accessibilityState={{ selected: shuffle }}
          containerClassName={cn(
            "h-11 w-11 items-center justify-center rounded-full",
            shuffle
              ? "border border-border-strong bg-moment-soft"
              : "bg-transparent",
          )}
        >
          <Shuffle size={20} color={shuffle ? tokens.primary : tokens.muted} />
        </PressableScale>
        <PressableScale
          hitSlop={8}
          onPress={onPrev}
          accessibilityRole="button"
          accessibilityLabel="Previous song"
          containerClassName="h-12 w-12 items-center justify-center rounded-full"
        >
          <SkipBack
            size={28}
            color={tokens.foreground}
            fill={tokens.foreground}
          />
        </PressableScale>
        <PressableScale
          onPress={onTogglePlayPause}
          scaleTo={0.93}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause" : "Play"}
          accessibilityState={{ busy: isResolving || isBuffering }}
          containerClassName={cn(
            "items-center justify-center rounded-full bg-primary shadow-xl",
            compactVertical ? "h-16 w-16" : "h-[72px] w-[72px]",
          )}
        >
          {isResolving || isBuffering ? (
            <ActivityIndicator
              size="large"
              colorClassName="accent-primary-foreground"
            />
          ) : isPlaying ? (
            <Pause
              size={30}
              color={tokens.primaryForeground}
              fill={tokens.primaryForeground}
            />
          ) : (
            <Play
              size={30}
              color={tokens.primaryForeground}
              fill={tokens.primaryForeground}
            />
          )}
        </PressableScale>
        <PressableScale
          hitSlop={8}
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel="Next song"
          containerClassName="h-12 w-12 items-center justify-center rounded-full"
        >
          <SkipForward
            size={28}
            color={tokens.foreground}
            fill={tokens.foreground}
          />
        </PressableScale>
        <PressableScale
          hitSlop={8}
          onPress={onCycleRepeat}
          accessibilityRole="button"
          accessibilityLabel={`Repeat mode: ${repeatMode}`}
          accessibilityState={{ selected: repeatMode !== "off" }}
          containerClassName={cn(
            "h-11 w-11 items-center justify-center rounded-full",
            repeatMode !== "off"
              ? "border border-border-strong bg-moment-soft"
              : "bg-transparent",
          )}
        >
          {repeatMode === "one" ? (
            <Repeat1 size={20} color={tokens.primary} />
          ) : (
            <Repeat
              size={20}
              color={repeatMode === "all" ? tokens.primary : tokens.muted}
            />
          )}
        </PressableScale>
      </View>
      <View className="flex-row items-center justify-center gap-2.5 pt-0.5">
        <PressableScale
          onPress={onOpenSpeed}
          accessibilityRole="button"
          accessibilityLabel={`Playback speed ${playbackRate}x. Tap to change.`}
          containerClassName="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2"
        >
          <Gauge size={14} color={tokens.muted} />
          <Text className="font-mono text-xs text-foreground">
            {playbackRate}x
          </Text>
        </PressableScale>
        <PressableScale
          onPress={onRefreshRadio}
          accessibilityRole="button"
          accessibilityLabel="Start moment radio"
          containerClassName="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2"
        >
          <Radio size={14} color={tokens.primary} />
          <Text className="text-xs font-semibold text-foreground">
            Moment Radio
          </Text>
        </PressableScale>
      </View>
    </>
  );
}
function PaneLayer({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { opacity: active ? 1 : 0, zIndex: active ? 1 : 0 },
      ]}
      pointerEvents={active ? "auto" : "none"}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
    >
      {children}
    </View>
  );
}
export default function PlayerScreen() {
  const { isWide, width, height } = useLayoutMetrics();
  const compactHeader = width < 390;
  const compactVertical = !isWide && height < 780;
  const artVerticalPadding = compactVertical ? 16 : 28;
  const reduced = useReducedMotion();
  const [artBounds, setArtBounds] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<PlayerViewMode>("artwork");
  const [sideMode, setSideMode] = useState<SidePaneMode>("queue");
  const [mountedPanes, setMountedPanes] = useState(() => ({
    lyrics: false,
    queue: isWide,
  }));
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [speedSheetOpen, setSpeedSheetOpen] = useState(false);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [downloadError, setDownloadError] = useState<{
    videoId: string;
    message: string;
  } | null>(null);
  const [sheetTarget, setSheetTarget] = useState<{
    track: Track;
    queueIndex: number;
  } | null>(null);
  const sleepOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissingRef = useRef(false);
  const sheetY = useSharedValue(reduced ? 0 : height);
  const backdropAlpha = useSharedValue(reduced ? 0 : 1);
  const artDragX = useSharedValue(0);
  const artScale = useSharedValue(1);
  const heartScale = useSharedValue(1);
  useEffect(() => {
    if (reduced) {
      sheetY.set(0);
      backdropAlpha.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
      return;
    }
    sheetY.set(withSpring(0, SPRING_SHEET));
    backdropAlpha.set(1);
  }, [backdropAlpha, reduced, sheetY]);
  const clearSleepOpenTimer = useCallback(() => {
    if (sleepOpenTimerRef.current) {
      clearTimeout(sleepOpenTimerRef.current);
      sleepOpenTimerRef.current = null;
    }
  }, []);
  useEffect(() => {
    return () => {
      clearSleepOpenTimer();
    };
  }, [clearSleepOpenTimer]);
  const {
    currentTrack,
    queueLength,
    queueIndex,
    isPlaying,
    isBuffering,
    isResolving,
    playbackError,
    offlineNotice,
    playbackRate,
    shuffle,
    repeatMode,
    sleepTimerEndsAt,
    sleepTimerMinutes,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      queueLength: s.queue.length,
      queueIndex: s.queueIndex,
      isPlaying: s.isPlaying,
      isBuffering: s.isBuffering,
      isResolving: s.isResolving,
      playbackError: s.playbackError,
      offlineNotice: s.offlineNotice,
      playbackRate: s.playbackRate,
      shuffle: s.shuffle,
      repeatMode: s.repeatMode,
      sleepTimerEndsAt: s.sleepTimerEndsAt,
      sleepTimerMinutes: s.sleepTimerMinutes,
    })),
  );
  const {
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
    jumpToQueueIndex,
    removeFromQueue,
    insertQueueItemAt,
    reorderQueue,
    toggleShuffle,
    cycleRepeatMode,
    setPlaybackRate,
    setSleepTimer,
    loadLyrics,
    startRadioFromTrack,
    clearError,
    clearOfflineNotice,
  } = usePlayerStore.getState();
  const activePaneMode = isWide ? sideMode : mode;
  useEffect(() => {
    if (currentTrack?.videoId && activePaneMode === "lyrics") {
      void usePlayerStore.getState().loadLyrics();
    }
  }, [activePaneMode, currentTrack?.videoId]);
  const { isLiked, toggleLike } = useLibraryStore(
    useShallow((s) => ({
      isLiked: currentTrack ? s.likedIds.has(currentTrack.videoId) : false,
      toggleLike: s.toggleLike,
    })),
  );
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  useEffect(() => {
    if (reduced) {
      artScale.set(1);
      return;
    }
    artScale.set(withSpring(isPlaying ? 1 : 0.94, SPRING_SNAP));
  }, [artScale, isPlaying, reduced]);
  const closeForNavigation = useCallback(() => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;
    clearSleepOpenTimer();
    goBackOrHome();
  }, [clearSleepOpenTimer]);
  const finishClose = closeForNavigation;
  const animateDismiss = useCallback(
    (velocityY = 0) => {
      if (dismissingRef.current) return;
      if (reduced) {
        backdropAlpha.set(
          withTiming(0, { duration: 150, easing: EASE_OUT }, (done) => {
            if (done) scheduleOnRN(finishClose);
          }),
        );
        return;
      }
      sheetY.set(
        withSpring(
          height,
          {
            duration: 280,
            dampingRatio: 1,
            overshootClamping: true,
            velocity: velocityY,
          },
          (done) => {
            if (done) scheduleOnRN(finishClose);
          },
        ),
      );
    },
    [backdropAlpha, finishClose, height, reduced, sheetY],
  );
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      clearSleepOpenTimer();
      if (actionSheetOpen || sheetTarget || sleepSheetOpen || speedSheetOpen)
        return false;
      if (!isWide && mode !== "artwork") {
        setMode("artwork");
        return true;
      }
      animateDismiss();
      return true;
    });
    return () => sub.remove();
  }, [
    actionSheetOpen,
    animateDismiss,
    clearSleepOpenTimer,
    isWide,
    mode,
    sheetTarget,
    sleepSheetOpen,
    speedSheetOpen,
  ]);
  const handleSelectMode = useCallback(
    (next: PlayerViewMode) => {
      if (next !== "artwork")
        setMountedPanes((prev) =>
          prev[next] ? prev : { ...prev, [next]: true },
        );
      setMode(next);
      if (next === "lyrics") void loadLyrics();
    },
    [loadLyrics],
  );
  const handleSelectSideMode = useCallback(
    (next: SidePaneMode) => {
      setMountedPanes((prev) =>
        prev[next] ? prev : { ...prev, [next]: true },
      );
      setSideMode(next);
      if (next === "lyrics") void loadLyrics();
    },
    [loadLyrics],
  );
  const handleSeek = useCallback(
    (sec: number) => {
      void seekTo(sec);
    },
    [seekTo],
  );
  const handleJumpToQueueIndex = useCallback(
    (idx: number) => {
      void jumpToQueueIndex(idx);
    },
    [jumpToQueueIndex],
  );
  const handleRemoveQueueItem = useCallback(
    (index: number) => {
      const removed = usePlayerStore.getState().queue[index];
      if (!removed) return;
      removeFromQueue(index);
      showToast({
        message: `Removed "${removed.title}"`,
        tone: "neutral",
        actionLabel: "Undo",
        onAction: () => insertQueueItemAt(removed, index),
      });
    },
    [insertQueueItemAt, removeFromQueue, showToast],
  );
  const handleArtBoundsLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: nextW, height: nextH } = e.nativeEvent.layout;
    setArtBounds((prev) =>
      Math.abs(prev.width - nextW) < 1 && Math.abs(prev.height - nextH) < 1
        ? prev
        : { width: nextW, height: nextH },
    );
  }, []);
  const openQueueMore = useCallback((track: Track, index: number) => {
    setSheetTarget({ track, queueIndex: index });
  }, []);
  const handleSkipNext = useCallback(() => void skipNext(), [skipNext]);
  const handleSkipPrev = useCallback(() => void skipPrevious(), [skipPrevious]);
  const headerDismissPan = usePanGesture({
    maxPointers: 1,
    activeOffsetY: 10,
    failOffsetX: [-18, 18],
    onUpdate: (e) => {
      if (reduced) return;
      sheetY.set(
        e.translationY >= 0
          ? e.translationY
          : rubberband(e.translationY, 120, 0.4),
      );
    },
    onDeactivate: (e) => {
      const projected = e.translationY + project(e.velocityY, 0.996);
      if (
        !e.canceled &&
        (projected > height * 0.25 || e.translationY > height * 0.28)
      )
        scheduleOnRN(animateDismiss, e.velocityY);
      else
        sheetY.set(withSpring(0, { ...SPRING_SHEET, velocity: e.velocityY }));
    },
  });
  const artworkVerticalPan = usePanGesture({
    maxPointers: 1,
    activeOffsetY: [-12, 12],
    failOffsetX: [-18, 18],
    onUpdate: (e) => {
      if (reduced) return;
      if (e.translationY >= 0) sheetY.set(e.translationY);
      else sheetY.set(rubberband(e.translationY, 110, 0.35));
    },
    onDeactivate: (e) => {
      const projected = e.translationY + project(e.velocityY, 0.996);
      if (
        !e.canceled &&
        (projected > height * 0.25 || e.translationY > height * 0.28)
      )
        scheduleOnRN(animateDismiss, e.velocityY);
      else {
        sheetY.set(withSpring(0, { ...SPRING_SHEET, velocity: e.velocityY }));
        if (
          !e.canceled &&
          !isWide &&
          (projected < -140 || e.translationY < -72)
        )
          scheduleOnRN(handleSelectMode, "queue");
      }
    },
  });
  const artworkSwipePan = usePanGesture({
    maxPointers: 1,
    activeOffsetX: [-18, 18],
    failOffsetY: [-16, 16],
    onUpdate: (e) => {
      if (!reduced) artDragX.set(rubberband(e.translationX, 180, 0.5));
    },
    onDeactivate: (e) => {
      const projected = e.translationX + project(e.velocityX, 0.99);
      artDragX.set(
        reduced ? 0 : withSpring(0, { ...SPRING_SNAP, velocity: e.velocityX }),
      );
      if (e.canceled) return;
      if (projected < -120 || e.translationX < -72)
        scheduleOnRN(handleSkipNext);
      else if (projected > 120 || e.translationX > 72)
        scheduleOnRN(handleSkipPrev);
    },
  });
  const artworkGesture = useCompetingGestures(
    artworkVerticalPan,
    artworkSwipePan,
  );
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: reduced ? backdropAlpha.get() : 1,
    transform: [{ translateY: sheetY.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity:
      backdropAlpha.get() *
      interpolate(
        sheetY.get(),
        [0, Math.max(1, height * 0.9)],
        [1, 0],
        Extrapolation.CLAMP,
      ),
  }));
  const artworkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: artDragX.get() }, { scale: artScale.get() }],
  }));
  const heartAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.get() }],
  }));
  if (!currentTrack) {
    return (
      <View className="flex-1 bg-background">
        <SafeArea className="flex-1 items-center justify-center px-6">
          <PlayPalLogo size={52} />
          <Text className="mt-4 text-lg font-bold text-foreground">
            No moment playing
          </Text>
          <Text className="mt-1 text-center text-xs font-medium text-muted">
            Pick any song from Home, Explore, or Search to start listening.
          </Text>
          <PressableScale
            onPress={goBackOrHome}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            containerClassName="mt-6 min-h-12 justify-center rounded-full bg-primary px-6 py-3"
          >
            <Text className="text-xs font-bold text-primary-foreground">
              Browse Music
            </Text>
          </PressableScale>
        </SafeArea>
      </View>
    );
  }
  const scopedDownloadError =
    downloadError?.videoId === currentTrack.videoId
      ? downloadError.message
      : null;
  const activeError = playbackError || scopedDownloadError;
  const handleRefreshRadio = () => {
    void startRadioFromTrack(currentTrack);
  };
  const artSize = computePlayerArtworkSize({
    containerWidth: artBounds.width,
    containerHeight: artBounds.height,
    windowWidth: width,
    windowHeight: height,
    verticalPadding: artVerticalPadding,
  });
  const handleLikePress = () => {
    if (!reduced) {
      heartScale.set(
        withSequence(
          withSpring(1.22, { duration: 150, dampingRatio: 0.6 }),
          withSpring(1, { duration: 220, dampingRatio: 0.8 }),
        ),
      );
    }
    void toggleLike(currentTrack).catch(() =>
      showToast({ message: "Unable to update like.", tone: "error" }),
    );
  };
  const queueSheetContext: QueueSheetContext | undefined = sheetTarget
    ? {
        index: sheetTarget.queueIndex,
        length: queueLength,
        isCurrent: sheetTarget.queueIndex === queueIndex,
        onReorder: reorderQueue,
        onRemove: handleRemoveQueueItem,
      }
    : undefined;
  const queueHeader = (
    <View className="mb-2 flex-row items-center justify-between px-1 pt-1">
      <Text className="text-sm font-bold text-foreground">
        Up Next · {formatTrackCount(queueLength)}
      </Text>
      <PressableScale
        onPress={handleRefreshRadio}
        accessibilityRole="button"
        accessibilityLabel="Refresh moment radio queue"
        containerClassName="min-h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5"
      >
        <Radio size={13} color={tokens.primary} />
        <Text className="text-xs font-bold text-foreground">Refresh Radio</Text>
      </PressableScale>
    </View>
  );
  const artworkView = (
    <GestureDetector gesture={artworkGesture}>
      <View
        className={cn(
          "flex-1 items-center justify-center",
          compactVertical ? "py-2" : "py-4",
        )}
      >
        <Animated.View
          style={[{ width: artSize, height: artSize }, artworkAnimStyle]}
          className="overflow-hidden rounded-3xl border border-border bg-surface"
        >
          {currentTrack.artworkUrl ? (
            <ExpoImage
              source={{ uri: currentTrack.artworkUrl }}
              recyclingKey={currentTrack.videoId}
              className="h-full w-full"
              contentFit="cover"
            />
          ) : (
            <View className="h-full w-full items-center justify-center">
              <PlayPalLogo size={68} />
            </View>
          )}
        </Animated.View>
      </View>
    </GestureDetector>
  );
  const controlsBlock = (
    <View className={compactVertical ? "gap-3" : "gap-4"}>
      {activeError || offlineNotice ? (
        <Pressable
          onPress={() => {
            if (playbackError) clearError();
            if (scopedDownloadError) setDownloadError(null);
            if (offlineNotice) clearOfflineNotice();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Dismiss notice: ${activeError || offlineNotice}`}
          className={cn(
            "flex-row items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5",
            activeError
              ? "border-danger/40 bg-danger/10"
              : "border-warning/40 bg-warning/10",
          )}
        >
          {!activeError && offlineNotice ? (
            <WifiOff size={14} color={tokens.warning} />
          ) : null}
          <Text
            numberOfLines={2}
            className="flex-1 pr-2 text-xs font-medium text-foreground"
          >
            {activeError || offlineNotice}
          </Text>
          <X size={14} color={tokens.foreground} />
        </Pressable>
      ) : null}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-heading font-extrabold leading-7 tracking-tight text-foreground"
          >
            {currentTrack.title}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mt-1"
            contentContainerClassName="items-center"
          >
            {currentTrack.artists.map((artist, idx) => (
              <View
                key={`${artist.id ?? artist.name}-${idx}`}
                className="flex-row items-center"
              >
                {idx > 0 ? (
                  <Text className="text-sm font-medium text-muted">, </Text>
                ) : null}
                <Pressable
                  disabled={!artist.id}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  accessibilityRole={artist.id ? "link" : undefined}
                  accessibilityLabel={`Open artist ${artist.name}`}
                  onPress={() => {
                    if (!artist.id) return;
                    closeForNavigation();
                    router.push({
                      pathname: "/artist/[id]",
                      params: { id: artist.id },
                    });
                  }}
                  className={artist.id ? "active:opacity-70" : undefined}
                >
                  <Text
                    className={cn(
                      "text-sm font-medium text-muted",
                      artist.id && "underline",
                    )}
                  >
                    {artist.name}
                  </Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
        <View className="flex-row items-center gap-2">
          <DownloadTrackButton
            track={currentTrack}
            onError={setDownloadError}
          />
          <PressableScale
            onPress={handleLikePress}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={
              isLiked ? "Remove from liked songs" : "Like song"
            }
            accessibilityState={{ selected: isLiked }}
            containerClassName="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
          >
            <Animated.View style={heartAnimStyle}>
              <Heart
                size={21}
                color={isLiked ? tokens.primary : tokens.foreground}
                fill={isLiked ? tokens.primary : "transparent"}
              />
            </Animated.View>
          </PressableScale>
        </View>
      </View>
      <SeekBar onSeek={handleSeek} />
      <PlayerControlsBar
        compactVertical={compactVertical}
        isPlaying={isPlaying}
        isResolving={isResolving}
        isBuffering={isBuffering}
        shuffle={shuffle}
        repeatMode={repeatMode}
        playbackRate={playbackRate}
        onToggleShuffle={toggleShuffle}
        onPrev={handleSkipPrev}
        onTogglePlayPause={togglePlayPause}
        onNext={handleSkipNext}
        onCycleRepeat={cycleRepeatMode}
        onOpenSpeed={() => {
          clearSleepOpenTimer();
          setSpeedSheetOpen(true);
        }}
        onRefreshRadio={handleRefreshRadio}
      />
    </View>
  );
  const lyricsAndQueuePanes = (activePane: "artwork" | "lyrics" | "queue") => (
    <>
      {mountedPanes.lyrics ? (
        <PaneLayer active={activePane === "lyrics"}>
          <ConnectedLyricsPane
            active={activePane === "lyrics"}
            onSeek={handleSeek}
          />
        </PaneLayer>
      ) : null}
      {mountedPanes.queue ? (
        <PaneLayer active={activePane === "queue"}>
          <View className={cn("flex-1", !isWide && "pt-2")}>
            {queueHeader}
            <ConnectedQueueList
              onSelect={handleJumpToQueueIndex}
              onRemove={handleRemoveQueueItem}
              onReorder={reorderQueue}
              onMorePress={openQueueMore}
            />
          </View>
        </PaneLayer>
      ) : null}
    </>
  );
  return (
    <View className="flex-1">
      <Animated.View
        style={backdropStyle}
        className="absolute inset-0 bg-scrim"
      />
      <Animated.View style={sheetStyle} className="flex-1 bg-background">
        <SafeArea
          edges={["top", "bottom", "left", "right"]}
          className={cn(
            "flex-1 justify-between px-5",
            compactVertical ? "pb-3 pt-1" : "pb-5 pt-1",
          )}
        >
          <GestureDetector gesture={headerDismissPan}>
            <View className={compactVertical ? "pb-1" : "pb-2"}>
              <View className="items-center pb-2 pt-1">
                <View className="h-1 w-10 rounded-full bg-border-strong" />
              </View>
              <View className="flex-row items-center justify-between">
                <PressableScale
                  onPress={() => animateDismiss()}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close player"
                  containerClassName="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
                >
                  <ChevronDown size={22} color={tokens.foreground} />
                </PressableScale>
                {!isWide ? (
                  <SegmentedControl
                    items={PLAYER_TABS}
                    value={mode}
                    onChange={handleSelectMode}
                    compact={compactHeader}
                  />
                ) : (
                  <Text className="text-xs font-bold uppercase tracking-widest text-muted">
                    Now Playing
                  </Text>
                )}
                <PressableScale
                  onPress={() => {
                    clearSleepOpenTimer();
                    setActionSheetOpen(true);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    sleepTimerEndsAt
                      ? "More song options, sleep timer active"
                      : "More song options"
                  }
                  containerClassName="relative h-11 w-11 items-center justify-center rounded-full border border-border bg-surface"
                >
                  <MoreVertical size={19} color={tokens.foreground} />
                  {sleepTimerEndsAt ? (
                    <View className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
                  ) : null}
                </PressableScale>
              </View>
            </View>
          </GestureDetector>
          {isWide ? (
            <View className="flex-1 flex-row items-stretch gap-8 pt-2">
              <View className="flex-1 justify-between pb-2">
                <View
                  className="flex-1 overflow-hidden"
                  onLayout={handleArtBoundsLayout}
                >
                  {artworkView}
                </View>
                {controlsBlock}
              </View>
              <View className="flex-1 pb-2">
                <View className="mb-3 items-center">
                  <SegmentedControl
                    items={SIDE_TABS}
                    value={sideMode}
                    onChange={handleSelectSideMode}
                  />
                </View>
                <View className="relative flex-1 overflow-hidden">
                  {lyricsAndQueuePanes(sideMode)}
                </View>
              </View>
            </View>
          ) : (
            <View className="flex-1 justify-between">
              <View
                className="relative flex-1 overflow-hidden"
                onLayout={handleArtBoundsLayout}
              >
                <PaneLayer active={mode === "artwork"}>{artworkView}</PaneLayer>
                {lyricsAndQueuePanes(mode)}
              </View>
              {controlsBlock}
            </View>
          )}
        </SafeArea>
      </Animated.View>
      <TrackActionSheet
        track={sheetTarget?.track ?? (actionSheetOpen ? currentTrack : null)}
        queueContext={queueSheetContext}
        onClose={() => {
          setActionSheetOpen(false);
          setSheetTarget(null);
        }}
        onOpenSleepTimer={
          sheetTarget
            ? undefined
            : () => {
                clearSleepOpenTimer();
                sleepOpenTimerRef.current = setTimeout(() => {
                  sleepOpenTimerRef.current = null;
                  setSleepSheetOpen(true);
                }, 260);
              }
        }
        sleepTimerActive={!sheetTarget && Boolean(sleepTimerEndsAt)}
        onBeforeNavigate={closeForNavigation}
      />
      <RadioOptionSheet
        visible={sleepSheetOpen}
        title="Sleep Timer"
        subtitle="Pause playback automatically after your chosen moment."
        options={SLEEP_OPTIONS}
        isSelected={(minutes) => sleepTimerMinutes === minutes}
        onDismiss={() => setSleepSheetOpen(false)}
        onSelect={setSleepTimer}
      />
      <RadioOptionSheet
        visible={speedSheetOpen}
        title="Playback Speed"
        subtitle="Choose how fast audio plays."
        options={SPEED_OPTIONS}
        isSelected={(rate) => Math.abs(playbackRate - rate) < 0.01}
        onDismiss={() => setSpeedSheetOpen(false)}
        onSelect={setPlaybackRate}
      />
    </View>
  );
}
