import { create } from 'zustand';
import { playbackController } from '@/services/audio/playback-controller';
import { applyQueueReorder, buildUpcomingItems } from '@/services/audio/queue-utils';
import { fetchLyricsForTrack } from '@/services/lyrics/lrclib';
import { settingsStorage } from '@/services/storage/settings';
import { fetchUpNextRadio } from '@/services/ytmusic/api';
import type { LyricsResult, RepeatMode, Track } from '@/types/music';
import { useLibraryStore } from './use-library-store';
import { useProgressStore } from './use-progress-store';
type StartRadioOptions = {
  advancePastSeed?: boolean;
};
type PlayerState = {
  queue: Track[];
  originalQueue: Track[];
  queueIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  isResolving: boolean;
  playbackError: string | null;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  sleepTimerEndsAt: number | null;
  sleepTimerMinutes: number | null;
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
  startRadioFromTrack: (seed: Track, options?: StartRadioOptions) => Promise<void>;
  clearError: () => void;
};
let initialized = false;
let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let activationEpoch = 0;
let radioEpoch = 0;
let lyricsAbortController: AbortController | null = null;
function cancelActiveLyricsFetch(): void {
  if (lyricsAbortController) {
    lyricsAbortController.abort();
    lyricsAbortController = null;
  }
}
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
  const commitQueueUpdate = (
    partial: Partial<PlayerState>,
    nextQueue: Track[],
    nextIndex: number,
    nextRepeatMode: RepeatMode = get().repeatMode,
  ) => {
    set(partial);
    settingsStorage.saveLastQueueSnapshot(nextQueue, nextIndex);
    void playbackController.syncUpcomingSlots(
      buildUpcomingItems(nextQueue, nextIndex, nextRepeatMode),
      useLibraryStore.getState().quality,
    );
  };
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
          commitQueueUpdate({ queue: updatedQueue }, updatedQueue, state.queueIndex, state.repeatMode);
        }
      } catch {}
    })();
  };
  const activateTrack = async (track: Track, queue: Track[], index: number) => {
    const myActivationEpoch = ++activationEpoch;
    radioEpoch++;
    cancelActiveLyricsFetch();
    const { quality, isLiked } = useLibraryStore.getState();
    const upcoming = buildUpcomingItems(queue, index, get().repeatMode);
    settingsStorage.saveLastQueueSnapshot(queue, index);
    set({
      queue,
      queueIndex: index,
      currentTrack: track,
      isPlaying: false,
      isBuffering: false,
      isResolving: true,
      playbackError: null,
      lyrics: null,
      lyricsLoading: false,
    });
    useProgressStore.getState().setProgress(0, track.durationSec || 0);
    try {
      const started = await playbackController.playTrack(
        track,
        quality,
        upcoming,
        isLiked(track.videoId),
      );
      if (myActivationEpoch !== activationEpoch) {
        return;
      }
      if (!started) {
        set({ isResolving: false });
        return;
      }
      set({ isResolving: false });
      void useLibraryStore.getState().logHistory(track);
      void get().loadLyrics();
      maybeTopUpRadio(track, queue, index);
    } catch (err) {
      if (myActivationEpoch !== activationEpoch) {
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
    playbackRate: 1,
    shuffle: false,
    repeatMode: 'off',
    sleepTimerEndsAt: null,
    sleepTimerMinutes: null,
    lyrics: null,
    lyricsLoading: false,
    init: () => {
      playbackController.setCallbacks({
        onStatus: (status) => {
          const { isPlaying, isBuffering, currentTrack } = get();
          if (isPlaying !== status.playing || isBuffering !== status.isBuffering) {
            set({ isPlaying: status.playing, isBuffering: status.isBuffering });
          }
          useProgressStore
            .getState()
            .setProgress(
              status.currentTime,
              status.duration > 0 ? status.duration : currentTrack?.durationSec ?? 0
            );
        },
        onTrackFinished: () => {
          const state = get();
          if (state.repeatMode === 'one') return;
          if (state.queueIndex + 1 < state.queue.length) {
            void get().skipNext();
          } else if (state.repeatMode === 'all' && state.queue.length > 0) {
            void activateTrack(state.queue[0], state.queue, 0);
          } else if (state.currentTrack && useLibraryStore.getState().autoRadio) {
            void get().startRadioFromTrack(state.currentTrack, {
              advancePastSeed: true,
            });
          } else {
            playbackController.pause();
            set({ isPlaying: false });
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
        onNextTrack: () => {
          void get().skipNext();
        },
        onPreviousTrack: () => {
          void get().skipPrevious();
        },
        onToggleLike: () => {
          const current = get().currentTrack;
          if (!current) return;
          void useLibraryStore.getState().toggleLike(current);
        },
      });
      if (initialized) return;
      initialized = true;
      const snapshot = settingsStorage.getLastQueueSnapshot();
      if (snapshot.queue.length > 0) {
        const restored = snapshot.queue[snapshot.index] ?? snapshot.queue[0];
        set({
          queue: snapshot.queue,
          originalQueue: snapshot.queue,
          queueIndex: snapshot.index,
          currentTrack: restored,
        });
        useProgressStore.getState().setProgress(0, restored.durationSec || 0);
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
        set({ playbackError: null });
        playbackController.play();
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
      } else if (currentTrack && useLibraryStore.getState().autoRadio) {
        await get().startRadioFromTrack(currentTrack, { advancePastSeed: true });
      } else if (currentTrack) {
        playbackController.pause();
        set({ isPlaying: false });
      }
    },
    skipPrevious: async () => {
      const { queue, queueIndex, repeatMode } = get();
      if (queue.length === 0) return;
      const prevIdx = queueIndex - 1;
      if (prevIdx >= 0) {
        await activateTrack(queue[prevIdx], queue, prevIdx);
      } else if (repeatMode === 'all') {
        const lastIdx = queue.length - 1;
        await activateTrack(queue[lastIdx], queue, lastIdx);
      } else {
        await playbackController.seekTo(0);
        useProgressStore.getState().setProgress(0, get().currentTrack?.durationSec ?? 0);
      }
    },
    seekTo: async (seconds) => {
      useProgressStore
        .getState()
        .setProgress(
          seconds,
          useProgressStore.getState().duration || get().currentTrack?.durationSec || 0
        );
      await playbackController.seekTo(seconds);
    },
    jumpToQueueIndex: async (index) => {
      const { queue } = get();
      if (index < 0 || index >= queue.length) return;
      await activateTrack(queue[index], queue, index);
    },
    addToQueue: (track) => {
      const { queue, originalQueue, queueIndex } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      if (queue.some((t) => t.videoId === track.videoId)) return;
      const nextQueue = [...queue, track];
      commitQueueUpdate(
        { queue: nextQueue, originalQueue: [...originalQueue, track] },
        nextQueue,
        queueIndex,
      );
    },
    playNext: (track) => {
      const { queue, queueIndex } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      const currentId = queue[queueIndex]?.videoId;
      if (currentId && track.videoId === currentId) return;
      const filtered = queue.filter((t) => t.videoId !== track.videoId);
      const newCurIdx = Math.max(0, filtered.findIndex((t) => t.videoId === currentId));
      const insertAt = Math.min(filtered.length, newCurIdx + 1);
      filtered.splice(insertAt, 0, track);
      commitQueueUpdate({ queue: filtered, queueIndex: newCurIdx }, filtered, newCurIdx);
    },
    removeFromQueue: (index) => {
      const { queue, queueIndex } = get();
      if (index < 0 || index >= queue.length || index === queueIndex) return;
      const nextQueue = queue.filter((_, i) => i !== index);
      const nextIndex = index < queueIndex ? queueIndex - 1 : queueIndex;
      commitQueueUpdate({ queue: nextQueue, queueIndex: nextIndex }, nextQueue, nextIndex);
    },
    reorderQueue: (fromIndex, toIndex) => {
      const { queue, queueIndex, shuffle } = get();
      const reordered = applyQueueReorder(queue, queueIndex, fromIndex, toIndex);
      if (reordered.queue === queue) return;
      commitQueueUpdate(
        {
          queue: reordered.queue,
          queueIndex: reordered.queueIndex,
          ...(shuffle ? {} : { originalQueue: reordered.queue }),
        },
        reordered.queue,
        reordered.queueIndex,
      );
    },
    toggleShuffle: () => {
      const { shuffle, queue, originalQueue, queueIndex } = get();
      const current = queue[queueIndex];
      if (!shuffle) {
        const shuffled = shufflePreservingCurrent(queue, queueIndex);
        commitQueueUpdate({ shuffle: true, queue: shuffled, queueIndex: 0 }, shuffled, 0);
      } else {
        const restored = originalQueue.length > 0 ? originalQueue : queue;
        const idx = current ? Math.max(0, restored.findIndex((t) => t.videoId === current.videoId)) : 0;
        commitQueueUpdate({ shuffle: false, queue: restored, queueIndex: idx }, restored, idx);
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
        set({ sleepTimerEndsAt: null, sleepTimerMinutes: null });
        return;
      }
      const endsAt = Date.now() + minutes * 60_000;
      set({ sleepTimerEndsAt: endsAt, sleepTimerMinutes: minutes });
      sleepTimerHandle = setTimeout(() => {
        playbackController.pause();
        set({ isPlaying: false, sleepTimerEndsAt: null, sleepTimerMinutes: null });
        sleepTimerHandle = null;
      }, minutes * 60_000);
    },
    loadLyrics: async (force = false) => {
      const track = get().currentTrack;
      if (!track) return;
      if (!force && get().lyrics?.videoId === track.videoId) return;
      cancelActiveLyricsFetch();
      const controller = new AbortController();
      lyricsAbortController = controller;
      set({ lyricsLoading: true });
      try {
        const res = await fetchLyricsForTrack(track, controller.signal);
        if (controller.signal.aborted || lyricsAbortController !== controller) return;
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyrics: res, lyricsLoading: false });
        }
      } catch {
        if (controller.signal.aborted || lyricsAbortController !== controller) return;
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyricsLoading: false });
        }
      }
    },
    startRadioFromTrack: async (seed, options = {}) => {
      const myRadioEpoch = ++radioEpoch;
      set({ isResolving: true, playbackError: null });
      try {
        const radio = await fetchUpNextRadio(seed.videoId);
        if (myRadioEpoch !== radioEpoch) return;
        const deduped = [seed, ...radio.filter((t) => t.videoId !== seed.videoId)];
        if (options.advancePastSeed) {
          if (deduped.length > 1) {
            await get().playTrack(deduped[1], deduped, 1);
          } else {
            playbackController.pause();
            set({ isResolving: false, isPlaying: false });
          }
          return;
        }
        await get().playTrack(seed, deduped, 0);
      } catch (err) {
        if (myRadioEpoch !== radioEpoch) return;
        const msg = err instanceof Error ? err.message : 'Unable to start radio.';
        set({ isResolving: false, playbackError: msg });
      }
    },
    clearError: () => set({ playbackError: null }),
  };
});
