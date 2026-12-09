import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import {
  CheckCircle2,
  ChevronDown,
  Disc3,
  Download,
  Gauge,
  Heart,
  ListMusic,
  Mic2,
  Moon,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { SeekBar } from '@/components/player/seek-bar';
import { PlayPalLogo } from '@/components/ui/playpal-logo';
import { ExpoImage, GradientView, SafeArea } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

type PlayerViewMode = 'artwork' | 'lyrics' | 'queue';

const SLEEP_OPTIONS = [
  { label: 'Off', minutes: null },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '60 min', minutes: 60 },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

export default function PlayerScreen() {
  const [mode, setMode] = useState<PlayerViewMode>('artwork');
  const [sleepModal, setSleepModal] = useState(false);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const momentAccentColor = usePlayerStore((s) => s.momentAccentColor);
  const sleepTimerEndsAt = usePlayerStore((s) => s.sleepTimerEndsAt);
  const lyrics = usePlayerStore((s) => s.lyrics);
  const lyricsLoading = usePlayerStore((s) => s.lyricsLoading);

  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const skipPrevious = usePlayerStore((s) => s.skipPrevious);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const loadLyrics = usePlayerStore((s) => s.loadLyrics);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const clearError = usePlayerStore((s) => s.clearError);

  const isLiked = useLibraryStore((s) =>
    currentTrack ? s.likedIds.has(currentTrack.videoId) : false
  );
  const isDownloaded = useLibraryStore((s) =>
    currentTrack ? s.downloadedTracks.some((d) => d.videoId === currentTrack.videoId) : false
  );
  const downloadProgress = useLibraryStore((s) =>
    currentTrack ? s.downloadProgress[currentTrack.videoId] : undefined
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const downloadError = useLibraryStore((s) => s.downloadError);
  const clearDownloadError = useLibraryStore((s) => s.clearDownloadError);

  const activeError = playbackError || downloadError;

  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const bgColor = useThemeColor('--color-background', '#0B0B0F');
  const successColor = useThemeColor('--color-success', '#10B981');

  const lyricsListRef = useRef<FlatList<{ timeMs: number; text: string }>>(null);

  const activeLyricIndex = useMemo(() => {
    if (!lyrics?.synced || lyrics.lines.length === 0) return -1;
    const posMs = currentTime * 1000;
    let found = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeMs <= posMs) found = i;
      else break;
    }
    return found;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (mode === 'lyrics' && activeLyricIndex >= 0 && lyrics?.synced) {
      lyricsListRef.current?.scrollToIndex({
        index: activeLyricIndex,
        animated: true,
        viewPosition: 0.4,
      });
    }
  }, [activeLyricIndex, mode, lyrics?.synced]);

  if (!currentTrack) {
    return (
      <SafeArea className="flex-1 items-center justify-center bg-background px-6">
        <PlayPalLogo size={52} />
        <Text className="mt-4 text-lg font-bold text-foreground">No moment playing</Text>
        <Text className="mt-1 text-center text-xs text-muted">
          Pick any song from Home, Explore, or Search to start listening.
        </Text>
        <Pressable
          onPress={() => router.back()}
          className="mt-6 rounded-full bg-primary px-6 py-3"
        >
          <Text className="text-xs font-bold text-primary-foreground">Browse Music</Text>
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
      <GradientView
        colors={[`${momentAccentColor}42`, `${momentAccentColor}12`, bgColor || '#0B0B0F']}
        locations={[0, 0.45, 0.92]}
        className="flex-1"
      >
        <SafeArea edges={['top', 'bottom']} className="flex-1 justify-between px-5 pb-5 pt-2">
          {/* Top Bar */}
          <View className="flex-row items-center justify-between py-2">
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface/70 active:opacity-80"
            >
              <ChevronDown size={22} color={fgColor} />
            </Pressable>

            {/* Mode Switcher */}
            <View className="flex-row rounded-full border border-border bg-surface/80 p-1">
              {(
                [
                  { key: 'artwork', label: 'Player', Icon: Disc3 },
                  { key: 'lyrics', label: 'Lyrics', Icon: Mic2 },
                  { key: 'queue', label: 'Queue', Icon: ListMusic },
                ] as const
              ).map(({ key, label, Icon }) => {
                const active = mode === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setMode(key);
                      if (key === 'lyrics') void loadLyrics();
                    }}
                    className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 ${
                      active ? 'bg-primary' : 'bg-transparent'
                    }`}
                  >
                    <Icon size={13} color={active ? '#0B0B0F' : mutedColor} />
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-primary-foreground' : 'text-muted'
                      }`}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => setSleepModal(true)}
              hitSlop={10}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface/70 active:opacity-80"
            >
              <Moon size={18} color={sleepTimerEndsAt ? momentAccentColor : fgColor} />
            </Pressable>
          </View>

          {/* Center Stage */}
          {mode === 'artwork' ? (
            <View className="flex-1 items-center justify-center py-4">
              <View className="aspect-square w-full max-w-85 overflow-hidden rounded-3xl border border-white/10 bg-surface shadow-2xl">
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
          ) : mode === 'lyrics' ? (
            <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border/70 bg-surface/55 p-4">
              {lyricsLoading ? (
                <View className="flex-1 items-center justify-center gap-2">
                  <ActivityIndicator size="large" colorClassName="accent-primary" />
                  <Text className="text-xs text-muted">Loading lyrics...</Text>
                </View>
              ) : lyrics?.synced && lyrics.lines.length > 0 ? (
                <FlatList
                  ref={lyricsListRef}
                  data={lyrics.lines}
                  keyExtractor={(item, idx) => `${item.timeMs}-${idx}`}
                  showsVerticalScrollIndicator={false}
                  contentContainerClassName="py-12 gap-4"
                  onScrollToIndexFailed={() => {}}
                  renderItem={({ item, index }) => {
                    const isCurrent = index === activeLyricIndex;
                    return (
                      <Pressable
                        onPress={() => void seekTo(item.timeMs / 1000)}
                        className="py-1 active:opacity-80"
                      >
                        <Text
                          className={`text-center leading-8 ${
                            isCurrent
                              ? 'text-2xl font-extrabold text-foreground'
                              : 'text-lg font-semibold text-muted/65'
                          }`}
                        >
                          {item.text}
                        </Text>
                      </Pressable>
                    );
                  }}
                />
              ) : lyrics?.plainText ? (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text className="mb-3 text-center text-[11px] font-bold uppercase tracking-widest text-primary">
                    {lyrics.source === 'ytmusic' ? 'YouTube Music Lyrics' : 'Lyrics'}
                  </Text>
                  <Text className="text-center text-base font-medium leading-7 text-foreground/90">
                    {lyrics.plainText}
                  </Text>
                </ScrollView>
              ) : (
                <View className="flex-1 items-center justify-center px-6">
                  <Mic2 size={32} color={mutedColor} />
                  <Text className="mt-3 text-base font-bold text-foreground">
                    Lyrics unavailable
                  </Text>
                  <Text className="mt-1 text-center text-xs text-muted">
                    No synced or plain lyrics found for this moment.
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <View className="my-3 flex-1 overflow-hidden rounded-3xl border border-border/70 bg-surface/65 p-3">
              <View className="mb-2 flex-row items-center justify-between px-2 pt-1">
                <Text className="text-sm font-bold text-foreground">
                  Up Next ({queue.length})
                </Text>
                <Pressable
                  onPress={() => void startRadioFromTrack(currentTrack)}
                  className="flex-row items-center gap-1.5 rounded-full bg-moment-soft px-3 py-1.5 active:opacity-80"
                >
                  <Radio size={13} color={momentAccentColor} />
                  <Text className="text-xs font-bold text-primary">Refresh Radio</Text>
                </Pressable>
              </View>
              <FlatList
                data={queue}
                keyExtractor={(t, i) => `${t.videoId}-${i}`}
                renderItem={({ item, index }) => {
                  const isCurrent = index === queueIndex;
                  return (
                    <Pressable
                      onPress={() => void jumpToQueueIndex(index)}
                      className={`flex-row items-center gap-3 rounded-xl px-2.5 py-2 ${
                        isCurrent ? 'bg-moment-soft/80' : 'active:bg-surface-elevated'
                      }`}
                    >
                      <ExpoImage
                        source={{ uri: item.artworkThumbUrl || item.artworkUrl }}
                        className="h-10 w-10 rounded-lg bg-surface-elevated"
                        contentFit="cover"
                      />
                      <View className="flex-1">
                        <Text
                          numberOfLines={1}
                          className={`text-sm font-semibold ${
                            isCurrent ? 'text-primary' : 'text-foreground'
                          }`}
                        >
                          {item.title}
                        </Text>
                        <Text numberOfLines={1} className="text-xs text-muted">
                          {item.artistNames}
                        </Text>
                      </View>
                      {!isCurrent ? (
                        <Pressable
                          hitSlop={8}
                          onPress={() => removeFromQueue(index)}
                          className="p-1.5"
                        >
                          <Trash2 size={15} color={mutedColor} />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  );
                }}
              />
            </View>
          )}

          {/* Error Banner */}
          {activeError ? (
            <Pressable
              onPress={() => {
                if (playbackError) clearError();
                if (downloadError) clearDownloadError();
              }}
              className="mb-2 flex-row items-center justify-between rounded-xl border border-danger/40 bg-danger/15 px-3 py-2"
            >
              <Text numberOfLines={2} className="flex-1 pr-2 text-xs font-medium text-danger">
                {activeError}
              </Text>
              <X size={14} color={fgColor} />
            </Pressable>
          ) : null}

          {/* Track Meta + Quick Actions */}
          <View className="gap-4">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text numberOfLines={1} className="text-xl font-extrabold text-foreground">
                  {currentTrack.title}
                </Text>
                <Pressable
                  disabled={!currentTrack.artists[0]?.id}
                  onPress={() => {
                    const artistId = currentTrack.artists[0]?.id;
                    if (artistId) {
                      router.back();
                      router.push({ pathname: '/artist/[id]', params: { id: artistId } });
                    }
                  }}
                >
                  <Text numberOfLines={1} className="mt-0.5 text-sm font-medium text-muted">
                    {currentTrack.artistNames}
                  </Text>
                </Pressable>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={() => {
                    if (!isDownloaded && typeof downloadProgress !== 'number') {
                      void startDownload(currentTrack);
                    }
                  }}
                  className="h-10 w-10 items-center justify-center rounded-full bg-surface/80 active:opacity-80"
                >
                  {isDownloaded ? (
                    <CheckCircle2 size={20} color={successColor} />
                  ) : typeof downloadProgress === 'number' ? (
                    <ActivityIndicator size="small" colorClassName="accent-primary" />
                  ) : (
                    <Download size={19} color={fgColor} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    void toggleLike(currentTrack);
                  }}
                  className="h-10 w-10 items-center justify-center rounded-full bg-surface/80 active:opacity-80"
                >
                  <Heart
                    size={21}
                    color={isLiked ? momentAccentColor : fgColor}
                    fill={isLiked ? momentAccentColor : 'transparent'}
                  />
                </Pressable>
              </View>
            </View>

            {/* Seek Bar */}
            <SeekBar
              currentTime={currentTime}
              duration={duration}
              onSeek={(sec) => void seekTo(sec)}
              accentColor={momentAccentColor}
            />

            {/* Primary Transport Controls */}
            <View className="flex-row items-center justify-between px-2">
              <Pressable
                hitSlop={8}
                onPress={() => {
                  void Haptics.selectionAsync();
                  toggleShuffle();
                }}
                className="h-10 w-10 items-center justify-center rounded-full active:bg-surface"
              >
                <Shuffle size={20} color={shuffle ? momentAccentColor : mutedColor} />
              </Pressable>

              <Pressable
                hitSlop={8}
                onPress={() => {
                  void Haptics.selectionAsync();
                  void skipPrevious();
                }}
                className="h-12 w-12 items-center justify-center rounded-full active:bg-surface"
              >
                <SkipBack size={28} color={fgColor} fill={fgColor} />
              </Pressable>

              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  togglePlayPause();
                }}
                className="h-18 w-18 items-center justify-center rounded-full bg-primary shadow-xl active:scale-95"
                style={{ backgroundColor: momentAccentColor }}
              >
                {isResolving || isBuffering ? (
                  <ActivityIndicator size="large" colorClassName="accent-primary-foreground" />
                ) : isPlaying ? (
                  <Pause size={30} color="#0B0B0F" fill="#0B0B0F" />
                ) : (
                  <Play size={30} color="#0B0B0F" fill="#0B0B0F" />
                )}
              </Pressable>

              <Pressable
                hitSlop={8}
                onPress={() => {
                  void Haptics.selectionAsync();
                  void skipNext();
                }}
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
                className="h-10 w-10 items-center justify-center rounded-full active:bg-surface"
              >
                {repeatMode === 'one' ? (
                  <Repeat1 size={20} color={momentAccentColor} />
                ) : (
                  <Repeat
                    size={20}
                    color={repeatMode === 'all' ? momentAccentColor : mutedColor}
                  />
                )}
              </Pressable>
            </View>

            {/* Footer Controls */}
            <View className="flex-row items-center justify-between pt-1">
              <Pressable
                onPress={cycleSpeed}
                className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1.5"
              >
                <Gauge size={13} color={mutedColor} />
                <Text className="font-mono text-xs text-foreground">
                  {playbackRate}x
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void startRadioFromTrack(currentTrack)}
                className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1.5"
              >
                <Radio size={13} color={momentAccentColor} />
                <Text className="text-xs font-semibold text-foreground">Moment Radio</Text>
              </Pressable>
            </View>
          </View>
        </SafeArea>
      </GradientView>

      {/* Sleep Timer Modal */}
      <Modal
        visible={sleepModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSleepModal(false)}
      >
        <Pressable
          onPress={() => setSleepModal(false)}
          className="flex-1 items-center justify-center bg-black/65 px-6"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full rounded-3xl border border-border bg-surface p-5"
          >
            <Text className="text-lg font-bold text-foreground">Sleep Timer</Text>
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
                  className="rounded-xl bg-surface-elevated px-4 py-3 active:opacity-80"
                >
                  <Text className="text-sm font-semibold text-foreground">{opt.label}</Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
