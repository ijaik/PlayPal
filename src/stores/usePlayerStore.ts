import { create } from 'zustand';
import { applyDynamicMomentAccent } from '@/lib/theme-glow';
import { playbackController } from '@/services/audio/playbackController';
import { applyQueueReorder, buildUpcomingItems } from '@/services/audio/queueUtils';
import { fetchLyricsForTrack } from '@/services/lyrics/lrclib';
import { settingsStorage } from '@/services/storage/settings';
import { fetchUpNextRadio } from '@/services/ytmusic/api';
import type { LyricsResult, RepeatMode, Track } from '@/types/music';
import { useLibraryStore } from './useLibraryStore';
type PlayerState = {
  queue: Track[];
  originalQueue: Track[];
  queueIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  isResolving: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  momentAccentColor: string;
  sleepTimerEndsAt: number | null;
  lyrics: LyricsResult | null;
  lyricsLoading: boolean;
  init: () => void;
  playTrack: (track: Track, newQueue?: Track[], startIndex?: number) => Promise<void>;
  playCollection: (tracks: Track[], shuffle?: boolean) => Promise<void>;
  togglePlayPause: () => void;
  skipNext: () => Promise<void>;
  skipPrevious: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  jumpToQueueIndex: (index: number) => Promise<void>;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  loadLyrics: (force?: boolean) => Promise<void>;
  startRadioFromTrack: (seed: Track) => Promise<void>;
  clearError: () => void;
};
let initialized = false;
let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
function shufflePreservingCurrent(tracks: Track[], currentIndex: number): Track[] {
  const current = tracks[currentIndex];
  const rest = tracks.filter((_, idx) => idx !== currentIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return current ? [current, ...rest] : rest;
}
export const usePlayerStore = create<PlayerState>((set, get) => {
  const maybeTopUpRadio = (track: Track, queue: Track[], index: number) => {
    if (!useLibraryStore.getState().autoRadio || queue.length - index > 3 || queue.length >= 40) {
      return;
    }
    void (async () => {
      try {
        const radioTracks = await fetchUpNextRadio(track.videoId);
        const state = get();
        const currentQueue = state.queue;
        const seen = new Set(currentQueue.map((t) => t.videoId));
        const additions = radioTracks.filter((t) => !seen.has(t.videoId)).slice(0, 12);
        if (additions.length > 0 && state.currentTrack?.videoId === track.videoId) {
          const updatedQueue = [...currentQueue, ...additions];
          set({ queue: updatedQueue });
          settingsStorage.saveLastQueueSnapshot(updatedQueue, state.queueIndex);
          void playbackController.syncUpcomingSlots(
            buildUpcomingItems(updatedQueue, state.queueIndex, state.repeatMode),
            useLibraryStore.getState().quality
          );
        }
      } catch {
      }
    })();
  };
  const activateTrack = async (track: Track, queue: Track[], index: number) => {
    const { quality, dynamicGlow } = useLibraryStore.getState();
    const upcoming = buildUpcomingItems(queue, index, get().repeatMode);
    const momentAccentColor = applyDynamicMomentAccent(track.videoId, dynamicGlow);
    settingsStorage.saveLastQueueSnapshot(queue, index);
    set({
      queue,
      queueIndex: index,
      currentTrack: track,
      isPlaying: false,
      isBuffering: false,
      isResolving: true,
      playbackError: null,
      currentTime: 0,
      duration: track.durationSec || 0,
      momentAccentColor,
      lyrics: null,
    });
    void useLibraryStore.getState().logHistory(track);
    try {
      const started = await playbackController.playTrack(track, quality, upcoming);
      if (!started || get().currentTrack?.videoId !== track.videoId) {
        return;
      }
      set({ isResolving: false });
      void get().loadLyrics();
      maybeTopUpRadio(track, queue, index);
    } catch (err) {
      if (get().currentTrack?.videoId !== track.videoId) {
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to stream this track.';
      set({ isResolving: false, isPlaying: false, playbackError: msg });
    }
  };
  return {
    queue: [],
    originalQueue: [],
    queueIndex: 0,
    currentTrack: null,
    isPlaying: false,
    isBuffering: false,
    isResolving: false,
    playbackError: null,
    currentTime: 0,
    duration: 0,
    playbackRate: 1,
    shuffle: false,
    repeatMode: 'off',
    momentAccentColor: '#F59E0B',
    sleepTimerEndsAt: null,
    lyrics: null,
    lyricsLoading: false,
    init: () => {
      playbackController.setCallbacks({
        onStatus: (status) => {
          set((state) => ({
            isPlaying: status.playing,
            isBuffering: status.isBuffering,
            currentTime: status.currentTime,
            duration: status.duration > 0 ? status.duration : state.currentTrack?.durationSec ?? 0,
          }));
        },
        onTrackFinished: () => {
          const state = get();
          if (state.repeatMode === 'one') return;
          if (state.queueIndex + 1 < state.queue.length) {
            void get().skipNext();
          } else if (state.repeatMode === 'all' && state.queue.length > 0) {
            void activateTrack(state.queue[0], state.queue, 0);
          } else if (state.currentTrack && useLibraryStore.getState().autoRadio) {
            void get().startRadioFromTrack(state.currentTrack);
          } else {
            playbackController.pause();
          }
        },
        onError: (message) => {
          set({
            playbackError: message,
            isResolving: false,
            isPlaying: false,
            isBuffering: false,
          });
        },
      });
      if (initialized) return;
      initialized = true;
      const snapshot = settingsStorage.getLastQueueSnapshot();
      if (snapshot.queue.length > 0) {
        const restored = snapshot.queue[snapshot.index] ?? snapshot.queue[0];
        const momentAccentColor = applyDynamicMomentAccent(
          restored.videoId,
          useLibraryStore.getState().dynamicGlow
        );
        set({
          queue: snapshot.queue,
          originalQueue: snapshot.queue,
          queueIndex: snapshot.index,
          currentTrack: restored,
          duration: restored.durationSec || 0,
          momentAccentColor,
        });
      }
    },
    playTrack: async (track, newQueue, startIndex) => {
      const state = get();
      let targetQueue = newQueue && newQueue.length > 0 ? [...newQueue] : state.queue;
      let targetIdx = startIndex ?? targetQueue.findIndex((t) => t.videoId === track.videoId);
      if (targetQueue.length === 0 || targetIdx === -1) {
        targetQueue = [track];
        targetIdx = 0;
      }
      const originalQueue = [...targetQueue];
      if (state.shuffle && targetQueue.length > 1) {
        targetQueue = shufflePreservingCurrent(targetQueue, targetIdx);
        targetIdx = 0;
      }
      set({ originalQueue });
      await activateTrack(targetQueue[targetIdx], targetQueue, targetIdx);
    },
    playCollection: async (tracks, shuffle = false) => {
      if (tracks.length === 0) return;
      const originalQueue = [...tracks];
      const nextQueue = shuffle
        ? shufflePreservingCurrent(tracks, Math.floor(Math.random() * tracks.length))
        : [...tracks];
      set({ shuffle, originalQueue });
      await activateTrack(nextQueue[0], nextQueue, 0);
    },
    togglePlayPause: () => {
      const { currentTrack, isPlaying, playbackError, queue, queueIndex } = get();
      if (!currentTrack) return;
      if (isPlaying) {
        playbackController.pause();
        set({ isPlaying: false });
      } else if (playbackError || !playbackController.hasLoadedTrack(currentTrack.videoId)) {
        void activateTrack(currentTrack, queue, queueIndex);
      } else {
        playbackController.play();
        set({ isPlaying: true });
      }
    },
    skipNext: async () => {
      const { queue, queueIndex, repeatMode, currentTrack } = get();
      if (queue.length === 0) return;
      const nextIdx = queueIndex + 1;
      if (nextIdx < queue.length) {
        await activateTrack(queue[nextIdx], queue, nextIdx);
      } else if (repeatMode === 'all') {
        await activateTrack(queue[0], queue, 0);
      } else if (currentTrack) {
        await get().startRadioFromTrack(currentTrack);
      }
    },
    skipPrevious: async () => {
      const { queue, queueIndex, currentTime, repeatMode } = get();
      if (queue.length === 0) return;
      if (currentTime > 3) {
        await playbackController.seekTo(0);
        set({ currentTime: 0 });
        return;
      }
      const prevIdx = queueIndex - 1;
      if (prevIdx >= 0) {
        await activateTrack(queue[prevIdx], queue, prevIdx);
      } else if (repeatMode === 'all') {
        const lastIdx = queue.length - 1;
        await activateTrack(queue[lastIdx], queue, lastIdx);
      } else {
        await playbackController.seekTo(0);
        set({ currentTime: 0 });
      }
    },
    seekTo: async (seconds) => {
      set({ currentTime: seconds });
      await playbackController.seekTo(seconds);
    },
    jumpToQueueIndex: async (index) => {
      const { queue } = get();
      if (index < 0 || index >= queue.length) return;
      await activateTrack(queue[index], queue, index);
    },
    addToQueue: (track) => {
      const { queue, originalQueue, queueIndex, repeatMode } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      if (queue.some((t) => t.videoId === track.videoId)) return;
      const nextQueue = [...queue, track];
      set({ queue: nextQueue, originalQueue: [...originalQueue, track] });
      settingsStorage.saveLastQueueSnapshot(nextQueue, queueIndex);
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(nextQueue, queueIndex, repeatMode),
        useLibraryStore.getState().quality
      );
    },
    playNext: (track) => {
      const { queue, queueIndex, repeatMode } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      const filtered = queue.filter((t) => t.videoId !== track.videoId);
      const currentId = queue[queueIndex]?.videoId;
      const newCurIdx = Math.max(0, filtered.findIndex((t) => t.videoId === currentId));
      const insertAt = Math.min(filtered.length, newCurIdx + 1);
      filtered.splice(insertAt, 0, track);
      set({ queue: filtered, queueIndex: newCurIdx });
      settingsStorage.saveLastQueueSnapshot(filtered, newCurIdx);
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(filtered, newCurIdx, repeatMode),
        useLibraryStore.getState().quality
      );
    },
    removeFromQueue: (index) => {
      const { queue, queueIndex, repeatMode } = get();
      if (index < 0 || index >= queue.length || index === queueIndex) return;
      const nextQueue = queue.filter((_, i) => i !== index);
      const nextIndex = index < queueIndex ? queueIndex - 1 : queueIndex;
      set({ queue: nextQueue, queueIndex: nextIndex });
      settingsStorage.saveLastQueueSnapshot(nextQueue, nextIndex);
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(nextQueue, nextIndex, repeatMode),
        useLibraryStore.getState().quality
      );
    },
    reorderQueue: (fromIndex, toIndex) => {
      const { queue, queueIndex, shuffle, repeatMode } = get();
      const reordered = applyQueueReorder(queue, queueIndex, fromIndex, toIndex);
      if (reordered.queue === queue) return;
      set({
        queue: reordered.queue,
        queueIndex: reordered.queueIndex,
        ...(shuffle ? {} : { originalQueue: reordered.queue }),
      });
      settingsStorage.saveLastQueueSnapshot(reordered.queue, reordered.queueIndex);
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(reordered.queue, reordered.queueIndex, repeatMode),
        useLibraryStore.getState().quality
      );
    },
    toggleShuffle: () => {
      const { shuffle, queue, originalQueue, queueIndex, repeatMode } = get();
      const current = queue[queueIndex];
      if (!shuffle) {
        const shuffled = shufflePreservingCurrent(queue, queueIndex);
        set({ shuffle: true, queue: shuffled, queueIndex: 0 });
        settingsStorage.saveLastQueueSnapshot(shuffled, 0);
        void playbackController.syncUpcomingSlots(
          buildUpcomingItems(shuffled, 0, repeatMode),
          useLibraryStore.getState().quality
        );
      } else {
        const restored = originalQueue.length > 0 ? originalQueue : queue;
        const idx = current ? Math.max(0, restored.findIndex((t) => t.videoId === current.videoId)) : 0;
        set({ shuffle: false, queue: restored, queueIndex: idx });
        settingsStorage.saveLastQueueSnapshot(restored, idx);
        void playbackController.syncUpcomingSlots(
          buildUpcomingItems(restored, idx, repeatMode),
          useLibraryStore.getState().quality
        );
      }
    },
    cycleRepeatMode: () => {
      const current = get().repeatMode;
      const next: RepeatMode = current === 'off' ? 'all' : current === 'all' ? 'one' : 'off';
      playbackController.setRepeatMode(next);
      set({ repeatMode: next });
      const { queue, queueIndex } = get();
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(queue, queueIndex, next),
        useLibraryStore.getState().quality
      );
    },
    setPlaybackRate: (rate) => {
      playbackController.setPlaybackRate(rate);
      set({ playbackRate: rate });
    },
    setSleepTimer: (minutes) => {
      if (sleepTimerHandle) {
        clearTimeout(sleepTimerHandle);
        sleepTimerHandle = null;
      }
      if (!minutes || minutes <= 0) {
        set({ sleepTimerEndsAt: null });
        return;
      }
      const endsAt = Date.now() + minutes * 60_000;
      set({ sleepTimerEndsAt: endsAt });
      sleepTimerHandle = setTimeout(() => {
        playbackController.pause();
        set({ isPlaying: false, sleepTimerEndsAt: null });
        sleepTimerHandle = null;
      }, minutes * 60_000);
    },
    loadLyrics: async (force = false) => {
      const track = get().currentTrack;
      if (!track) return;
      if (!force && get().lyrics?.videoId === track.videoId) return;
      set({ lyricsLoading: true });
      try {
        const res = await fetchLyricsForTrack(track);
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyrics: res, lyricsLoading: false });
        }
      } catch {
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyricsLoading: false });
        }
      }
    },
    startRadioFromTrack: async (seed) => {
      set({ isResolving: true, playbackError: null });
      try {
        const radio = await fetchUpNextRadio(seed.videoId);
        const deduped = [seed, ...radio.filter((t) => t.videoId !== seed.videoId)];
        await get().playTrack(seed, deduped, 0);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start radio.';
        set({ isResolving: false, playbackError: msg });
      }
    },
    clearError: () => set({ playbackError: null }),
  };
});
