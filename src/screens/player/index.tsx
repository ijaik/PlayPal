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
  X,
  WifiOff,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useShallow } from "zustand/react/shallow";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { PlayPalLogo } from "@/components/ui/playpal-logo";
import { ExpoImage, SafeArea } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { computePlayerArtworkSize } from "@/screens/player/artwork-layout";
import { LyricsPane } from "@/screens/player/lyrics-pane";
import { QueueList } from "@/screens/player/queue-list";
import { SeekBar } from "@/screens/player/seek-bar";
import { SleepTimerSheet } from "@/screens/player/sleep-timer-sheet";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
type PlayerViewMode = "artwork" | "lyrics" | "queue";
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];
export default function PlayerScreen() {
  const { isWide, width, height } = useLayoutMetrics();
  const compactHeader = width < 390;
  const compactVertical = !isWide && height < 780;
  const artVerticalPadding = compactVertical ? 16 : 32;
  const [artBounds, setArtBounds] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<PlayerViewMode>("artwork");
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const sleepOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (sleepOpenTimerRef.current) {
        clearTimeout(sleepOpenTimerRef.current);
        sleepOpenTimerRef.current = null;
      }
    };
  }, []);
  const {
    currentTrack,
    queue,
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
    lyrics,
    lyricsLoading,
  } = usePlayerStore(
    useShallow((s) => ({
      currentTrack: s.currentTrack,
      queue: s.queue,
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
      lyrics: s.lyrics,
      lyricsLoading: s.lyricsLoading,
    })),
  );
  const {
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
    jumpToQueueIndex,
    removeFromQueue,
    reorderQueue,
    toggleShuffle,
    cycleRepeatMode,
    setPlaybackRate,
    setSleepTimer,
    loadLyrics,
    startRadioFromTrack,
    clearError,
    clearOfflineNotice,
  } = usePlayerStore(
    useShallow((s) => ({
      togglePlayPause: s.togglePlayPause,
      skipNext: s.skipNext,
      skipPrevious: s.skipPrevious,
      seekTo: s.seekTo,
      jumpToQueueIndex: s.jumpToQueueIndex,
      removeFromQueue: s.removeFromQueue,
      reorderQueue: s.reorderQueue,
      toggleShuffle: s.toggleShuffle,
      cycleRepeatMode: s.cycleRepeatMode,
      setPlaybackRate: s.setPlaybackRate,
      setSleepTimer: s.setSleepTimer,
      loadLyrics: s.loadLyrics,
      startRadioFromTrack: s.startRadioFromTrack,
      clearError: s.clearError,
      clearOfflineNotice: s.clearOfflineNotice,
    })),
  );
  const {
    isLiked,
    isDownloaded,
    downloadProgress,
    toggleLike,
    startDownload,
    downloadError,
    clearDownloadError,
  } = useLibraryStore(
    useShallow((s) => ({
      isLiked: currentTrack ? s.likedIds.has(currentTrack.videoId) : false,
      isDownloaded: currentTrack
        ? s.downloadedIds.has(currentTrack.videoId)
        : false,
      downloadProgress: currentTrack
        ? s.downloadProgress[currentTrack.videoId]
        : undefined,
      toggleLike: s.toggleLike,
      startDownload: s.startDownload,
      downloadError: s.downloadError,
      clearDownloadError: s.clearDownloadError,
    })),
  );
  const activeError = playbackError || downloadError;
  const tokens = useThemeTokens();
  if (!currentTrack) {
    return (
      <SafeArea className="flex-1 items-center justify-center bg-background px-6">
        <PlayPalLogo size={52} />
        <Text className="mt-4 text-lg font-bold text-foreground">
          No moment playing
        </Text>
        <Text className="mt-1 text-center font-sans text-xs text-muted">
          Pick any song from Home, Explore, or Search to start listening.
        </Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          className="mt-6 min-h-12 rounded-full bg-primary px-6 py-3"
        >
          <Text className="text-xs font-bold text-primary-foreground">
            Browse Music
          </Text>
        </Pressable>
      </SafeArea>
    );
  }
  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };
  const artSize = computePlayerArtworkSize({
    containerWidth: artBounds.width,
    containerHeight: artBounds.height,
    windowWidth: width,
    windowHeight: height,
    verticalPadding: artVerticalPadding,
  });
  return (
    <View className="flex-1 bg-background">
      <View className="flex-1">
        <SafeArea
          edges={["top", "bottom", "left", "right"]}
          className={cn(
            "flex-1 justify-between px-5",
            compactVertical ? "pb-3 pt-1" : "pb-5 pt-2",
          )}
        >
          <View
            className={cn(
              "flex-row items-center justify-between",
              compactVertical ? "py-1" : "py-2",
            )}
          >
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close player"
              className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-elevated active:opacity-80"
            >
              <ChevronDown size={22} color={tokens.foreground} />
            </Pressable>
            <View className="flex-row rounded-full border border-border bg-surface-elevated p-1">
              {(
                [
                  { key: "artwork", label: "Player", Icon: Disc3 },
                  { key: "lyrics", label: "Lyrics", Icon: Mic2 },
                  { key: "queue", label: "Queue", Icon: ListMusic },
                ] as const
              ).map(({ key, label, Icon }) => {
                const active = mode === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setMode(key);
                      if (key === "lyrics") void loadLyrics();
                    }}
                    accessibilityRole="tab"
                    accessibilityLabel={`${label} view`}
                    accessibilityState={{ selected: active }}
                    hitSlop={4}
                    className={cn(
                      "min-h-11 flex-row items-center gap-1.5 rounded-full py-2",
                      compactHeader ? "px-3.5" : "px-3",
                      active ? "bg-primary" : "bg-transparent",
                    )}
                  >
                    <Icon
                      size={14}
                      color={
                        active ? tokens.primaryForeground : tokens.secondary
                      }
                    />
                    {compactHeader ? null : (
                      <Text
                        className={cn(
                          "text-xs font-bold",
                          active ? "text-primary-foreground" : "text-secondary",
                        )}
                      >
                        {label}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => {
                setActionSheetOpen(true);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="More song options"
              className="relative h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-elevated active:opacity-80"
            >
              <MoreVertical size={19} color={tokens.foreground} />
              {sleepTimerEndsAt ? (
                <View className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
              ) : null}
            </Pressable>
          </View>

          <View
            className={
              isWide ? "flex-1 flex-row items-stretch gap-6" : "flex-1"
            }
          >
            <View
              className="flex-1 overflow-hidden"
              onLayout={(e) => {
                const { width: nextW, height: nextH } = e.nativeEvent.layout;
                setArtBounds((prev) =>
                  Math.abs(prev.width - nextW) < 1 &&
                  Math.abs(prev.height - nextH) < 1
                    ? prev
                    : { width: nextW, height: nextH },
                );
              }}
            >
              {mode === "artwork" ? (
                <View
                  className={cn(
                    "flex-1 items-center justify-center",
                    compactVertical ? "py-2" : "py-4",
                  )}
                >
                  <View
                    style={{ width: artSize, height: artSize }}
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
                  </View>
                </View>
              ) : mode === "lyrics" ? (
                <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border bg-surface p-4">
                  <LyricsPane
                    lyrics={lyrics}
                    loading={lyricsLoading}
                    onSeek={(sec) => void seekTo(sec)}
                  />
                </View>
              ) : (
                <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border bg-surface p-3">
                  <View className="mb-2 flex-row items-center justify-between px-2 pt-1">
                    <Text className="text-sm font-bold text-foreground">
                      Up Next ({queue.length})
                    </Text>
                    <Pressable
                      onPress={() => void startRadioFromTrack(currentTrack)}
                      accessibilityRole="button"
                      accessibilityLabel="Refresh moment radio queue"
                      className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-moment-soft px-3 py-1.5 active:opacity-80"
                    >
                      <Radio size={13} color={tokens.primary} />
                      <Text className="text-xs font-bold text-primary">
                        Refresh Radio
                      </Text>
                    </Pressable>
                  </View>
                  <QueueList
                    queue={queue}
                    queueIndex={queueIndex}
                    onSelect={(idx) => void jumpToQueueIndex(idx)}
                    onRemove={removeFromQueue}
                    onReorder={reorderQueue}
                    onMorePress={setSheetTrack}
                  />
                </View>
              )}
            </View>
            <View className={isWide ? "w-95 justify-center" : ""}>
              {activeError || offlineNotice ? (
                <Pressable
                  onPress={() => {
                    if (playbackError) clearError();
                    if (downloadError) clearDownloadError();
                    if (offlineNotice) clearOfflineNotice();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Dismiss notice: ${activeError || offlineNotice}`}
                  className={cn(
                    "mb-2 flex-row items-center justify-between gap-2 rounded-xl border px-3 py-2",
                    activeError
                      ? "border-danger/40 bg-danger/15"
                      : "border-warning/40 bg-warning/15",
                  )}
                >
                  {!activeError && offlineNotice ? (
                    <WifiOff size={14} color={tokens.warning} />
                  ) : null}
                  <Text
                    numberOfLines={2}
                    className={cn(
                      "flex-1 pr-2 text-xs font-medium",
                      activeError ? "text-danger" : "text-warning",
                    )}
                  >
                    {activeError || offlineNotice}
                  </Text>
                  <X size={14} color={tokens.foreground} />
                </Pressable>
              ) : null}
              <View className={compactVertical ? "gap-3" : "gap-4"}>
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
                            <Text className="text-sm font-medium text-muted">
                              ,{" "}
                            </Text>
                          ) : null}
                          <Pressable
                            disabled={!artist.id}
                            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                            accessibilityRole={artist.id ? "link" : undefined}
                            accessibilityLabel={`Open artist ${artist.name}`}
                            onPress={() => {
                              if (!artist.id) return;
                              router.back();
                              router.push({
                                pathname: "/artist/[id]",
                                params: { id: artist.id },
                              });
                            }}
                            className={
                              artist.id ? "active:opacity-70" : undefined
                            }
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
                    <Pressable
                      onPress={() => {
                        if (
                          !isDownloaded &&
                          typeof downloadProgress !== "number"
                        ) {
                          void startDownload(currentTrack);
                        }
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isDownloaded
                          ? "Downloaded for offline playback"
                          : "Download for offline playback"
                      }
                      accessibilityState={{
                        selected: isDownloaded,
                        busy: typeof downloadProgress === "number",
                      }}
                      className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-elevated active:opacity-80"
                    >
                      {isDownloaded ? (
                        <CheckCircle2 size={20} color={tokens.success} />
                      ) : typeof downloadProgress === "number" ? (
                        <ActivityIndicator
                          size="small"
                          colorClassName="accent-primary"
                        />
                      ) : (
                        <Download size={19} color={tokens.foreground} />
                      )}
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        void toggleLike(currentTrack);
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isLiked ? "Remove from liked songs" : "Like song"
                      }
                      accessibilityState={{ selected: isLiked }}
                      className="h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-elevated active:opacity-80"
                    >
                      <Heart
                        size={21}
                        color={isLiked ? tokens.primary : tokens.foreground}
                        fill={isLiked ? tokens.primary : "transparent"}
                      />
                    </Pressable>
                  </View>
                </View>
                <SeekBar onSeek={(sec) => void seekTo(sec)} />
                <View className="flex-row items-center justify-between px-2">
                  <Pressable
                    hitSlop={8}
                    onPress={toggleShuffle}
                    accessibilityRole="button"
                    accessibilityLabel="Shuffle queue"
                    accessibilityState={{ selected: shuffle }}
                    className={cn(
                      "h-11 w-11 items-center justify-center rounded-full",
                      shuffle
                        ? "border border-border-strong bg-moment-soft"
                        : "active:bg-surface",
                    )}
                  >
                    <Shuffle
                      size={20}
                      color={shuffle ? tokens.primary : tokens.secondary}
                      fill={shuffle ? tokens.primary : "transparent"}
                    />
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void skipPrevious();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Previous song"
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-surface"
                  >
                    <SkipBack
                      size={28}
                      color={tokens.foreground}
                      fill={tokens.foreground}
                    />
                  </Pressable>
                  <Pressable
                    onPress={togglePlayPause}
                    accessibilityRole="button"
                    accessibilityLabel={isPlaying ? "Pause" : "Play"}
                    accessibilityState={{ busy: isResolving || isBuffering }}
                    className={cn(
                      "items-center justify-center rounded-full bg-primary shadow-xl active:scale-95",
                      compactVertical ? "h-16 w-16" : "h-18 w-18",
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
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void skipNext();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Next song"
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-surface"
                  >
                    <SkipForward
                      size={28}
                      color={tokens.foreground}
                      fill={tokens.foreground}
                    />
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={cycleRepeatMode}
                    accessibilityRole="button"
                    accessibilityLabel={`Repeat mode: ${repeatMode}`}
                    accessibilityState={{ selected: repeatMode !== "off" }}
                    className={cn(
                      "h-11 w-11 items-center justify-center rounded-full",
                      repeatMode !== "off"
                        ? "border border-border-strong bg-moment-soft"
                        : "active:bg-surface",
                    )}
                  >
                    {repeatMode === "one" ? (
                      <Repeat1
                        size={20}
                        color={tokens.primary}
                        fill={tokens.primary}
                      />
                    ) : (
                      <Repeat
                        size={20}
                        color={
                          repeatMode === "all"
                            ? tokens.primary
                            : tokens.secondary
                        }
                        fill={
                          repeatMode === "all" ? tokens.primary : "transparent"
                        }
                      />
                    )}
                  </Pressable>
                </View>
                <View className="flex-row items-center justify-between pt-1">
                  <Pressable
                    onPress={cycleSpeed}
                    accessibilityRole="button"
                    accessibilityLabel={`Playback speed ${playbackRate}x. Tap to change.`}
                    className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border-strong bg-surface-elevated px-3 py-1.5"
                  >
                    <Gauge size={13} color={tokens.secondary} />
                    <Text className="font-mono text-xs text-foreground">
                      {playbackRate}x
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void startRadioFromTrack(currentTrack)}
                    accessibilityRole="button"
                    accessibilityLabel="Start moment radio"
                    className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border-strong bg-surface-elevated px-3 py-1.5"
                  >
                    <Radio size={13} color={tokens.primary} />
                    <Text className="text-xs font-semibold text-foreground">
                      Moment Radio
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </SafeArea>
      </View>
      <TrackActionSheet
        track={sheetTrack ?? (actionSheetOpen ? currentTrack : null)}
        onClose={() => {
          setActionSheetOpen(false);
          setSheetTrack(null);
        }}
        onOpenSleepTimer={
          sheetTrack
            ? undefined
            : () => {
                if (sleepOpenTimerRef.current) {
                  clearTimeout(sleepOpenTimerRef.current);
                }
                sleepOpenTimerRef.current = setTimeout(() => {
                  sleepOpenTimerRef.current = null;
                  setSleepSheetOpen(true);
                }, 260);
              }
        }
        sleepTimerActive={!sheetTrack && Boolean(sleepTimerEndsAt)}
        onBeforeNavigate={() => router.back()}
      />
      <SleepTimerSheet
        visible={sleepSheetOpen}
        selectedMinutes={sleepTimerMinutes}
        onDismiss={() => setSleepSheetOpen(false)}
        onSelect={setSleepTimer}
      />
    </View>
  );
}
