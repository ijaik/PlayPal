import * as Haptics from "expo-haptics";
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
} from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { LyricsPane } from "@/components/player/lyrics-pane";
import { QueueList } from "@/components/player/queue-list";
import { SeekBar } from "@/components/player/seek-bar";
import { PlayPalLogo } from "@/components/ui/playpal-logo";
import { ExpoImage, SafeArea } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/lib/use-layout-metrics";
import { useThemeColor } from "@/lib/use-theme-color";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
type PlayerViewMode = "artwork" | "lyrics" | "queue";
const SLEEP_OPTIONS = [
  { label: "Off", minutes: null },
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "45 min", minutes: 45 },
  { label: "60 min", minutes: 60 },
];
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];
export default function PlayerScreen() {
  const { isWide, width } = useLayoutMetrics();
  const compactHeader = width < 390;
  const reducedMotion = useReducedMotion();
  const [mode, setMode] = useState<PlayerViewMode>("artwork");
  const [sleepModal, setSleepModal] = useState(false);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);
  const lyrics = usePlayerStore((s) => s.lyrics);
  const lyricsLoading = usePlayerStore((s) => s.lyricsLoading);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const skipPrevious = usePlayerStore((s) => s.skipPrevious);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const loadLyrics = usePlayerStore((s) => s.loadLyrics);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const clearError = usePlayerStore((s) => s.clearError);
  const isLiked = useLibraryStore((s) =>
    currentTrack ? s.likedIds.has(currentTrack.videoId) : false,
  );
  const isDownloaded = useLibraryStore((s) =>
    currentTrack
      ? s.downloadedTracks.some((d) => d.videoId === currentTrack.videoId)
      : false,
  );
  const downloadProgress = useLibraryStore((s) =>
    currentTrack ? s.downloadProgress[currentTrack.videoId] : undefined,
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const downloadError = useLibraryStore((s) => s.downloadError);
  const clearDownloadError = useLibraryStore((s) => s.clearDownloadError);
  const activeError = playbackError || downloadError;
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const mutedColor = useThemeColor("--color-muted", "#A3A3A3");
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  const successColor = useThemeColor("--color-success", "#70C995");
  if (!currentTrack) {
    return (
      <SafeArea className="flex-1 items-center justify-center bg-background px-6">
        <PlayPalLogo size={52} />
        <Text className="mt-4 text-lg font-bold text-foreground">
          No moment playing
        </Text>
        <Text className="mt-1 text-center text-xs text-muted">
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
    void Haptics.selectionAsync();
  };
  return (
    <View className="flex-1 bg-background">
      <View className="flex-1">
        <SafeArea
          edges={["top", "bottom"]}
          className="flex-1 justify-between px-5 pb-5 pt-2"
        >
          <View className="flex-row items-center justify-between py-2">
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close player"
              className="h-11 w-11 items-center justify-center rounded-full bg-surface/70 active:opacity-80"
            >
              <ChevronDown size={22} color={fgColor} />
            </Pressable>
            <View className="flex-row rounded-full bg-surface/80 p-1">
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
                    className={`min-h-11 flex-row items-center gap-1.5 rounded-full py-2 ${
                      compactHeader ? "px-3.5" : "px-3"
                    } ${active ? "bg-primary" : "bg-transparent"}`}
                  >
                    <Icon size={14} color={active ? primaryFg : mutedColor} />
                    {compactHeader ? null : (
                      <Text
                        className={`text-xs font-bold ${
                          active ? "text-primary-foreground" : "text-muted"
                        }`}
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
                void Haptics.selectionAsync();
                setActionSheetOpen(true);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="More song options"
              className="relative h-11 w-11 items-center justify-center rounded-full bg-surface/70 active:opacity-80"
            >
              <MoreVertical size={19} color={fgColor} />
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
            <View className="flex-1">
              {mode === "artwork" ? (
                <View className="flex-1 items-center justify-center py-4">
                  <View className="aspect-square w-full max-w-85 overflow-hidden rounded-3xl border border-border bg-surface shadow-2xl">
                    {currentTrack.artworkUrl ? (
                      <ExpoImage
                        source={{ uri: currentTrack.artworkUrl }}
                        className="h-full w-full"
                        contentFit="cover"
                        transition={220}
                      />
                    ) : (
                      <View className="h-full w-full items-center justify-center">
                        <PlayPalLogo size={68} />
                      </View>
                    )}
                  </View>
                </View>
              ) : mode === "lyrics" ? (
                <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border/70 bg-surface/55 p-4">
                  <LyricsPane
                    lyrics={lyrics}
                    loading={lyricsLoading}
                    onSeek={(sec) => void seekTo(sec)}
                  />
                </View>
              ) : (
                <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border/70 bg-surface/65 p-3">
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
                      <Radio size={13} color={primaryColor} />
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
                  />
                </View>
              )}
            </View>
            <View className={isWide ? "w-95 justify-center" : ""}>
              {activeError ? (
                <Pressable
                  onPress={() => {
                    if (playbackError) clearError();
                    if (downloadError) clearDownloadError();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Dismiss error: ${activeError}`}
                  className="mb-2 flex-row items-center justify-between rounded-xl border border-danger/40 bg-danger/15 px-3 py-2"
                >
                  <Text
                    numberOfLines={2}
                    className="flex-1 pr-2 text-xs font-medium text-danger"
                  >
                    {activeError}
                  </Text>
                  <X size={14} color={fgColor} />
                </Pressable>
              ) : null}
              <View className="gap-4">
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1">
                    <Text
                      numberOfLines={1}
                      className="text-[22px] font-extrabold leading-7 tracking-tight text-foreground"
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
                              void Haptics.selectionAsync();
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
                              className={`text-sm font-medium ${
                                artist.id
                                  ? "text-muted underline"
                                  : "text-muted"
                              }`}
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
                      className="h-11 w-11 items-center justify-center rounded-full bg-surface/80 active:opacity-80"
                    >
                      {isDownloaded ? (
                        <CheckCircle2 size={20} color={successColor} />
                      ) : typeof downloadProgress === "number" ? (
                        <ActivityIndicator
                          size="small"
                          colorClassName="accent-primary"
                        />
                      ) : (
                        <Download size={19} color={fgColor} />
                      )}
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        void Haptics.selectionAsync();
                        void toggleLike(currentTrack);
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isLiked ? "Remove from liked songs" : "Like song"
                      }
                      accessibilityState={{ selected: isLiked }}
                      className="h-11 w-11 items-center justify-center rounded-full bg-surface/80 active:opacity-80"
                    >
                      <Heart
                        size={21}
                        color={isLiked ? primaryColor : fgColor}
                        fill={isLiked ? primaryColor : "transparent"}
                      />
                    </Pressable>
                  </View>
                </View>
                <SeekBar
                  onSeek={(sec) => void seekTo(sec)}
                  accentColor={primaryColor}
                />
                <View className="flex-row items-center justify-between px-2">
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      toggleShuffle();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Shuffle queue"
                    accessibilityState={{ selected: shuffle }}
                    className={`h-11 w-11 items-center justify-center rounded-full ${
                      shuffle
                        ? "border border-primary/40 bg-moment-soft"
                        : "active:bg-surface"
                    }`}
                  >
                    <Shuffle
                      size={20}
                      color={shuffle ? primaryColor : mutedColor}
                      fill={shuffle ? primaryColor : "transparent"}
                    />
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      void skipPrevious();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Previous song"
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-surface"
                  >
                    <SkipBack size={28} color={fgColor} fill={fgColor} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      void Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Medium,
                      );
                      togglePlayPause();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={isPlaying ? "Pause" : "Play"}
                    accessibilityState={{ busy: isResolving || isBuffering }}
                    className="h-18 w-18 items-center justify-center rounded-full bg-primary shadow-xl active:scale-95"
                  >
                    {isResolving || isBuffering ? (
                      <ActivityIndicator
                        size="large"
                        colorClassName="accent-primary-foreground"
                      />
                    ) : isPlaying ? (
                      <Pause size={30} color={primaryFg} fill={primaryFg} />
                    ) : (
                      <Play size={30} color={primaryFg} fill={primaryFg} />
                    )}
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      void skipNext();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Next song"
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-surface"
                  >
                    <SkipForward size={28} color={fgColor} fill={fgColor} />
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      cycleRepeatMode();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Repeat mode: ${repeatMode}`}
                    accessibilityState={{ selected: repeatMode !== "off" }}
                    className={`h-11 w-11 items-center justify-center rounded-full ${
                      repeatMode !== "off"
                        ? "border border-primary/40 bg-moment-soft"
                        : "active:bg-surface"
                    }`}
                  >
                    {repeatMode === "one" ? (
                      <Repeat1
                        size={20}
                        color={primaryColor}
                        fill={primaryColor}
                      />
                    ) : (
                      <Repeat
                        size={20}
                        color={repeatMode === "all" ? primaryColor : mutedColor}
                        fill={
                          repeatMode === "all" ? primaryColor : "transparent"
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
                    className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1.5"
                  >
                    <Gauge size={13} color={mutedColor} />
                    <Text className="font-mono text-xs text-foreground">
                      {playbackRate}x
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void startRadioFromTrack(currentTrack)}
                    accessibilityRole="button"
                    accessibilityLabel="Start moment radio"
                    className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1.5"
                  >
                    <Radio size={13} color={primaryColor} />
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
        track={actionSheetOpen ? currentTrack : null}
        onClose={() => setActionSheetOpen(false)}
        onOpenSleepTimer={() => setSleepModal(true)}
        sleepTimerActive={Boolean(sleepTimerEndsAt)}
        onBeforeNavigate={() => router.back()}
      />
      <Modal
        visible={sleepModal}
        transparent
        animationType={reducedMotion ? "none" : "fade"}
        statusBarTranslucent
        onRequestClose={() => setSleepModal(false)}
      >
        <Pressable
          onPress={() => setSleepModal(false)}
          className="flex-1 items-center justify-center bg-scrim px-6"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full rounded-3xl border border-border bg-surface p-5"
          >
            <Text className="text-lg font-bold text-foreground">
              Sleep Timer
            </Text>
            <Text className="mt-1 text-xs text-muted">
              Pause playback automatically after your chosen moment.
            </Text>
            <View className="mt-4 gap-2">
              {SLEEP_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.label}
                  onPress={() => {
                    setSleepTimer(opt.minutes);
                    setSleepModal(false);
                    void Haptics.selectionAsync();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    opt.minutes
                      ? `Stop playback in ${opt.minutes} minutes`
                      : "Turn off sleep timer"
                  }
                  className="min-h-12 justify-center rounded-xl bg-surface-elevated px-4 py-3 active:opacity-80"
                >
                  <Text className="text-sm font-semibold text-foreground">
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
