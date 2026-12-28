import { create } from "zustand";
import {
  isDeviceOffline,
  isNetworkError,
  OFFLINE_LIBRARY_FALLBACK_MESSAGE,
  OFFLINE_NO_SAVED_MESSAGE,
  OFFLINE_SKIPPED_MESSAGE,
  OFFLINE_STREAM_MESSAGE,
  OFFLINE_TRACK_UNAVAILABLE_MESSAGE,
  toUserPlaybackError,
} from "@/lib/network";
import { playbackController } from "@/services/audio/playback-controller";
import {
  applyQueueReorder,
  buildUpcomingItems,
} from "@/services/audio/queue-utils";
import { fetchLyricsForTrack } from "@/services/lyrics/lrclib";
import {
  getOfflinePlayableTracks,
  hasLocalAudioFile,
} from "@/services/storage/downloads";
import { settingsStorage } from "@/services/storage/settings";
import { warnDev } from "@/lib/dev-warn";
import { fetchUpNextRadio } from "@/services/ytmusic/api";
import { shuffledCopy } from "@/services/ytmusic/surprise-utils";
import type { LyricsResult, RepeatMode, Track } from "@/types/music";
import { useLibraryStore } from "./use-library-store";
import { useProgressStore } from "./use-progress-store";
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
  offlineNotice: string | null;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  sleepTimerEndsAt: number | null;
  sleepTimerMinutes: number | null;
  lyrics: LyricsResult | null;
  lyricsLoading: boolean;
  init: () => void;
  playTrack: (
    track: Track,
    newQueue?: Track[],
    startIndex?: number,
  ) => Promise<void>;
  playCollection: (tracks: Track[], shuffle?: boolean) => Promise<void>;
  togglePlayPause: () => void;
  skipNext: () => Promise<void>;
  skipPrevious: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  jumpToQueueIndex: (index: number) => Promise<void>;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  insertQueueItemAt: (track: Track, index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  loadLyrics: (force?: boolean) => Promise<void>;
  startRadioFromTrack: (
    seed: Track,
    options?: StartRadioOptions,
  ) => Promise<void>;
  clearError: () => void;
  clearOfflineNotice: () => void;
};
let initialized = false;
let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let requestEpoch = 0;
let activationEpoch = 0;
let radioEpoch = 0;
function nextRequestEpoch(): number {
  radioEpoch++;
  return ++requestEpoch;
}
let lyricsAbortController: AbortController | null = null;
function cancelActiveLyricsFetch(): void {
  if (lyricsAbortController) {
    lyricsAbortController.abort();
    lyricsAbortController = null;
  }
}
function shufflePreservingCurrent(
  tracks: Track[],
  currentIndex: number,
): Track[] {
  const current = tracks[currentIndex];
  const rest = shuffledCopy(tracks.filter((_, idx) => idx !== currentIndex));
  return current ? [current, ...rest] : rest;
}
async function findLocalTrackIndexInQueue(
  queue: Track[],
  currentIndex: number,
  direction: 1 | -1,
  repeatMode: RepeatMode,
): Promise<number> {
  const candidateIndices: number[] = [];
  if (direction === 1) {
    for (let i = currentIndex + 1; i < queue.length; i++)
      candidateIndices.push(i);
    if (repeatMode === "all") {
      for (let i = 0; i < currentIndex; i++) candidateIndices.push(i);
    }
  } else {
    for (let i = currentIndex - 1; i >= 0; i--) candidateIndices.push(i);
    if (repeatMode === "all") {
      for (let i = queue.length - 1; i > currentIndex; i--)
        candidateIndices.push(i);
    }
  }
  for (const idx of candidateIndices) {
    if (await hasLocalAudioFile(queue[idx].videoId)) {
      return idx;
    }
  }
  return -1;
}
export const usePlayerStore = create<PlayerState>((set, get) => {
  const commitQueueUpdate = (
    partial: Partial<PlayerState>,
    nextQueue: Track[],
    nextIndex: number,
    nextRepeatMode: RepeatMode = get().repeatMode,
  ) => {
    set(partial);
    settingsStorage.scheduleLastQueueSnapshot(nextQueue, nextIndex);
    void playbackController.syncUpcomingSlots(
      buildUpcomingItems(nextQueue, nextIndex, nextRepeatMode),
      useLibraryStore.getState().quality,
    );
  };
  const maybeTopUpRadio = (
    track: Track,
    queue: Track[],
    index: number,
    expectedActivationEpoch: number,
  ) => {
    if (
      !useLibraryStore.getState().autoRadio ||
      queue.length - index > 3 ||
      queue.length >= 40
    )
      return;
    void (async () => {
      try {
        if (await isDeviceOffline()) return;
        if (expectedActivationEpoch !== activationEpoch) return;
        const radioTracks = await fetchUpNextRadio(track.videoId);
        const state = get();
        if (expectedActivationEpoch !== activationEpoch) return;
        const currentQueue = state.queue;
        const seen = new Set(currentQueue.map((t) => t.videoId));
        const additions = radioTracks
          .filter((t) => !seen.has(t.videoId))
          .slice(0, 12);
        if (
          additions.length > 0 &&
          state.currentTrack?.videoId === track.videoId
        ) {
          const updatedQueue = [...currentQueue, ...additions];
          const origSeen = new Set(state.originalQueue.map((t) => t.videoId));
          const origAdditions = additions.filter(
            (t) => !origSeen.has(t.videoId),
          );
          const nextOriginalQueue = !state.shuffle
            ? updatedQueue
            : origAdditions.length > 0
              ? [...state.originalQueue, ...origAdditions]
              : state.originalQueue;
          commitQueueUpdate(
            { queue: updatedQueue, originalQueue: nextOriginalQueue },
            updatedQueue,
            state.queueIndex,
            state.repeatMode,
          );
        }
      } catch (err) {
        warnDev("playerStore.maybeTopUpRadio", err);
      }
    })();
  };
  const clearSleepTimerState = () => {
    if (sleepTimerHandle) {
      clearTimeout(sleepTimerHandle);
      sleepTimerHandle = null;
    }
    set({ sleepTimerEndsAt: null, sleepTimerMinutes: null });
  };
  type ActivateTrackOptions = {
    track: Track;
    queue: Track[];
    index: number;
    notice?: string | null;
    expectedRequestEpoch?: number;
    nextOriginalQueue?: Track[];
    nextShuffle?: boolean;
  };
  const activateTrack = async ({
    track,
    queue,
    index,
    notice = null,
    expectedRequestEpoch,
    nextOriginalQueue,
    nextShuffle,
  }: ActivateTrackOptions) => {
    if (
      expectedRequestEpoch !== undefined &&
      expectedRequestEpoch !== requestEpoch
    )
      return;
    const myActivationEpoch = ++activationEpoch;
    radioEpoch++;
    cancelActiveLyricsFetch();
    const { quality, isLiked } = useLibraryStore.getState();
    const upcoming = buildUpcomingItems(queue, index, get().repeatMode);
    settingsStorage.scheduleLastQueueSnapshot(queue, index);
    set({
      queue,
      queueIndex: index,
      currentTrack: track,
      isPlaying: false,
      isBuffering: false,
      isResolving: true,
      playbackError: null,
      offlineNotice: notice,
      lyrics: null,
      lyricsLoading: false,
      ...(nextOriginalQueue ? { originalQueue: nextOriginalQueue } : {}),
      ...(nextShuffle !== undefined ? { shuffle: nextShuffle } : {}),
    });
    useProgressStore.getState().setProgress(0, track.durationSec || 0);
    try {
      const started = await playbackController.playTrack(track, quality, {
        upcomingTracks: upcoming,
        isLiked: isLiked(track.videoId),
      });
      if (myActivationEpoch !== activationEpoch) return;
      if (!started) {
        set({ isResolving: false });
        return;
      }
      set({ isResolving: false });
      void useLibraryStore.getState().logHistory(track);
      maybeTopUpRadio(track, queue, index, myActivationEpoch);
    } catch (err) {
      if (myActivationEpoch !== activationEpoch) return;
      const offline = isNetworkError(err) || (await isDeviceOffline());
      if (myActivationEpoch !== activationEpoch) return;
      if (offline) {
        set({
          isResolving: false,
          isPlaying: false,
          playbackError: null,
          offlineNotice: OFFLINE_STREAM_MESSAGE,
        });
        return;
      }
      set({
        isResolving: false,
        isPlaying: false,
        playbackError: toUserPlaybackError(err, false),
      });
    }
  };
  const navigateOffline = async (
    direction: 1 | -1,
    fromAutoFinish: boolean,
    expectedRequestEpoch: number,
  ): Promise<void> => {
    const { queue, queueIndex, repeatMode, currentTrack } = get();
    const localQueueIdx = await findLocalTrackIndexInQueue(
      queue,
      queueIndex,
      direction,
      repeatMode,
    );
    if (expectedRequestEpoch !== requestEpoch) return;
    if (localQueueIdx !== -1) {
      await activateTrack({
        track: queue[localQueueIdx],
        queue,
        index: localQueueIdx,
        notice: OFFLINE_SKIPPED_MESSAGE,
        expectedRequestEpoch,
      });
      return;
    }
    const localTracks = await getOfflinePlayableTracks();
    if (expectedRequestEpoch !== requestEpoch) return;
    const otherLocalTracks = currentTrack
      ? localTracks.filter((t) => t.videoId !== currentTrack.videoId)
      : localTracks;
    if (otherLocalTracks.length > 0) {
      await activateTrack({
        track: otherLocalTracks[0],
        queue: otherLocalTracks,
        index: 0,
        notice: OFFLINE_LIBRARY_FALLBACK_MESSAGE,
        expectedRequestEpoch,
        nextOriginalQueue: otherLocalTracks,
        nextShuffle: false,
      });
      return;
    }
    if (fromAutoFinish) {
      playbackController.pause();
      set({
        isPlaying: false,
        isResolving: false,
        offlineNotice: OFFLINE_NO_SAVED_MESSAGE,
      });
      return;
    }
    set({
      isResolving: false,
      offlineNotice: OFFLINE_NO_SAVED_MESSAGE,
    });
  };
  const finishWithAutoRadioOrPause = async (
    seed: Track | null,
    fromAutoFinish: boolean,
    expectedRequestEpoch: number,
  ): Promise<void> => {
    if (await isDeviceOffline()) {
      if (expectedRequestEpoch !== requestEpoch) return;
      if (fromAutoFinish && !useLibraryStore.getState().autoRadio) {
        playbackController.pause();
        set({ isPlaying: false });
        return;
      }
      await navigateOffline(1, fromAutoFinish, expectedRequestEpoch);
      return;
    }
    if (expectedRequestEpoch !== requestEpoch) return;
    if (seed && useLibraryStore.getState().autoRadio)
      await get().startRadioFromTrack(seed, { advancePastSeed: true });
    else if (seed) {
      playbackController.pause();
      set({ isPlaying: false });
    }
  };
  const canActivateOfflineTrack = async (
    track: Track,
    expectedRequestEpoch: number,
  ): Promise<boolean> => {
    if (!(await isDeviceOffline()))
      return expectedRequestEpoch === requestEpoch;
    if (expectedRequestEpoch !== requestEpoch) return false;
    const hasLocal = await hasLocalAudioFile(track.videoId);
    if (expectedRequestEpoch !== requestEpoch) return false;
    if (hasLocal) return true;
    const { currentTrack, isPlaying } = get();
    if (
      currentTrack &&
      isPlaying &&
      playbackController.hasLoadedTrack(currentTrack.videoId)
    ) {
      set({
        isResolving: false,
        offlineNotice: OFFLINE_TRACK_UNAVAILABLE_MESSAGE,
      });
      return false;
    }
    set({ isResolving: false, offlineNotice: OFFLINE_STREAM_MESSAGE });
    return false;
  };
  const stepQueueTrack = async (
    queue: Track[],
    targetIdx: number,
    direction: 1 | -1,
    expectedRequestEpoch: number,
    fromAutoFinish: boolean,
  ): Promise<void> => {
    if (await isDeviceOffline()) {
      if (expectedRequestEpoch !== requestEpoch) return;
      const hasLocal = await hasLocalAudioFile(queue[targetIdx].videoId);
      if (expectedRequestEpoch !== requestEpoch) return;
      if (hasLocal)
        await activateTrack({
          track: queue[targetIdx],
          queue,
          index: targetIdx,
          expectedRequestEpoch,
        });
      else
        await navigateOffline(direction, fromAutoFinish, expectedRequestEpoch);
      return;
    }
    if (expectedRequestEpoch !== requestEpoch) return;
    await activateTrack({
      track: queue[targetIdx],
      queue,
      index: targetIdx,
      expectedRequestEpoch,
    });
  };
  const performSkipNext = async (fromAutoFinish: boolean): Promise<void> => {
    const myRequestEpoch = nextRequestEpoch();
    const { queue, queueIndex, repeatMode, currentTrack } = get();
    if (queue.length === 0) return;
    const nextIdx =
      queueIndex + 1 < queue.length
        ? queueIndex + 1
        : repeatMode === "all"
          ? 0
          : -1;
    if (nextIdx < 0) {
      await finishWithAutoRadioOrPause(
        currentTrack,
        fromAutoFinish,
        myRequestEpoch,
      );
      return;
    }
    await stepQueueTrack(queue, nextIdx, 1, myRequestEpoch, fromAutoFinish);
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
    offlineNotice: null,
    playbackRate: 1,
    shuffle: false,
    repeatMode: "off",
    sleepTimerEndsAt: null,
    sleepTimerMinutes: null,
    lyrics: null,
    lyricsLoading: false,
    init: () => {
      playbackController.setCallbacks({
        onStatus: (status) => {
          const { isPlaying, isBuffering, currentTrack, sleepTimerEndsAt } =
            get();
          if (sleepTimerEndsAt !== null && Date.now() >= sleepTimerEndsAt) {
            playbackController.pause();
            clearSleepTimerState();
            set({ isPlaying: false, isBuffering: false });
            return;
          }
          if (
            isPlaying !== status.playing ||
            isBuffering !== status.isBuffering
          ) {
            set({ isPlaying: status.playing, isBuffering: status.isBuffering });
          }
          useProgressStore
            .getState()
            .setProgress(
              status.currentTime,
              status.duration > 0
                ? status.duration
                : (currentTrack?.durationSec ?? 0),
            );
        },
        onTrackFinished: () => {
          const state = get();
          if (state.repeatMode === "one") return;
          if (
            state.queueIndex + 1 < state.queue.length ||
            state.repeatMode === "all"
          ) {
            void performSkipNext(true);
            return;
          }
          if (state.currentTrack && useLibraryStore.getState().autoRadio) {
            const myRequestEpoch = nextRequestEpoch();
            void finishWithAutoRadioOrPause(
              state.currentTrack,
              true,
              myRequestEpoch,
            );
            return;
          }
          playbackController.pause();
          set({ isPlaying: false });
        },
        onError: (message, isOffline) => {
          if (isOffline || isNetworkError(message)) {
            set({
              playbackError: null,
              offlineNotice: OFFLINE_STREAM_MESSAGE,
              isResolving: false,
              isPlaying: false,
              isBuffering: false,
            });
            return;
          }
          set({
            playbackError: toUserPlaybackError(message, false),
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
          void useLibraryStore
            .getState()
            .toggleLike(current)
            .catch((err) => warnDev("playerStore.onToggleLike", err));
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
      const myRequestEpoch = nextRequestEpoch();
      if (!(await canActivateOfflineTrack(track, myRequestEpoch))) return;
      const state = get();
      let targetQueue =
        newQueue && newQueue.length > 0 ? [...newQueue] : state.queue;
      let targetIdx =
        startIndex ?? targetQueue.findIndex((t) => t.videoId === track.videoId);
      if (targetQueue.length === 0 || targetIdx === -1) {
        targetQueue = [track];
        targetIdx = 0;
      }
      const originalQueue =
        newQueue && newQueue.length > 0
          ? [...targetQueue]
          : state.originalQueue;
      if (state.shuffle && targetQueue.length > 1) {
        targetQueue = shufflePreservingCurrent(targetQueue, targetIdx);
        targetIdx = 0;
      }
      await activateTrack({
        track: targetQueue[targetIdx],
        queue: targetQueue,
        index: targetIdx,
        expectedRequestEpoch: myRequestEpoch,
        nextOriginalQueue: originalQueue,
      });
    },
    playCollection: async (tracks, shuffle = false) => {
      if (tracks.length === 0) return;
      const myRequestEpoch = nextRequestEpoch();
      const originalQueue = [...tracks];
      const nextQueue = shuffle
        ? shufflePreservingCurrent(
            tracks,
            Math.floor(Math.random() * tracks.length),
          )
        : [...tracks];
      if (await isDeviceOffline()) {
        if (myRequestEpoch !== requestEpoch) return;
        for (let i = 0; i < nextQueue.length; i++) {
          const hasLocal = await hasLocalAudioFile(nextQueue[i].videoId);
          if (myRequestEpoch !== requestEpoch) return;
          if (hasLocal) {
            await activateTrack({
              track: nextQueue[i],
              queue: nextQueue,
              index: i,
              notice: i > 0 ? OFFLINE_SKIPPED_MESSAGE : null,
              expectedRequestEpoch: myRequestEpoch,
              nextOriginalQueue: originalQueue,
              nextShuffle: shuffle,
            });
            return;
          }
        }
        set({ offlineNotice: OFFLINE_STREAM_MESSAGE });
        return;
      }
      if (myRequestEpoch !== requestEpoch) return;
      await activateTrack({
        track: nextQueue[0],
        queue: nextQueue,
        index: 0,
        expectedRequestEpoch: myRequestEpoch,
        nextOriginalQueue: originalQueue,
        nextShuffle: shuffle,
      });
    },
    togglePlayPause: () => {
      const {
        currentTrack,
        isPlaying,
        isResolving,
        playbackError,
        queue,
        queueIndex,
      } = get();
      if (!currentTrack || isResolving) return;
      if (isPlaying) {
        playbackController.pause();
        set({ isPlaying: false });
      } else if (
        playbackError ||
        !playbackController.hasLoadedTrack(currentTrack.videoId)
      ) {
        const myRequestEpoch = nextRequestEpoch();
        void activateTrack({
          track: currentTrack,
          queue,
          index: queueIndex,
          expectedRequestEpoch: myRequestEpoch,
        });
      } else {
        set({ playbackError: null });
        playbackController.play();
      }
    },
    skipNext: async () => {
      await performSkipNext(false);
    },
    skipPrevious: async () => {
      const myRequestEpoch = nextRequestEpoch();
      const { queue, queueIndex, repeatMode } = get();
      if (queue.length === 0) return;
      const prevIdx =
        queueIndex - 1 >= 0
          ? queueIndex - 1
          : repeatMode === "all"
            ? queue.length - 1
            : -1;
      if (prevIdx >= 0) {
        await stepQueueTrack(queue, prevIdx, -1, myRequestEpoch, false);
      } else {
        await playbackController
          .seekTo(0)
          .catch((err) => warnDev("playerStore.skipPreviousSeek", err));
        useProgressStore
          .getState()
          .setProgress(0, get().currentTrack?.durationSec ?? 0);
      }
    },
    seekTo: async (seconds) => {
      useProgressStore
        .getState()
        .setProgress(
          seconds,
          useProgressStore.getState().duration ||
            get().currentTrack?.durationSec ||
            0,
        );
      await playbackController
        .seekTo(seconds)
        .catch((err) => warnDev("playerStore.seekTo", err));
    },
    jumpToQueueIndex: async (index) => {
      const { queue } = get();
      if (index < 0 || index >= queue.length) return;
      const myRequestEpoch = nextRequestEpoch();
      if (!(await canActivateOfflineTrack(queue[index], myRequestEpoch)))
        return;
      await activateTrack({
        track: queue[index],
        queue,
        index,
        expectedRequestEpoch: myRequestEpoch,
      });
    },
    addToQueue: (track) => {
      const { queue, originalQueue, queueIndex, shuffle } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      if (queue.some((t) => t.videoId === track.videoId)) return;
      const nextQueue = [...queue, track];
      commitQueueUpdate(
        {
          queue: nextQueue,
          originalQueue: shuffle ? [...originalQueue, track] : nextQueue,
        },
        nextQueue,
        queueIndex,
      );
    },
    playNext: (track) => {
      const { queue, originalQueue, queueIndex, shuffle } = get();
      if (queue.length === 0) {
        void get().playTrack(track);
        return;
      }
      const currentId = queue[queueIndex]?.videoId;
      if (currentId && track.videoId === currentId) return;
      const filtered = queue.filter((t) => t.videoId !== track.videoId);
      const newCurIdx = Math.max(
        0,
        filtered.findIndex((t) => t.videoId === currentId),
      );
      const insertAt = Math.min(filtered.length, newCurIdx + 1);
      filtered.splice(insertAt, 0, track);
      const nextOriginalQueue = !shuffle
        ? filtered
        : originalQueue.some((t) => t.videoId === track.videoId)
          ? originalQueue
          : [...originalQueue, track];
      commitQueueUpdate(
        {
          queue: filtered,
          queueIndex: newCurIdx,
          originalQueue: nextOriginalQueue,
        },
        filtered,
        newCurIdx,
      );
    },
    removeFromQueue: (index) => {
      const { queue, originalQueue, queueIndex, shuffle } = get();
      if (index < 0 || index >= queue.length || index === queueIndex) return;
      const removed = queue[index];
      const nextQueue = queue.filter((_, i) => i !== index);
      const nextIndex = index < queueIndex ? queueIndex - 1 : queueIndex;
      let nextOriginalQueue = nextQueue;
      if (shuffle) {
        const origIdx = originalQueue.findIndex(
          (t) => t.videoId === removed.videoId,
        );
        nextOriginalQueue =
          origIdx >= 0
            ? originalQueue.filter((_, i) => i !== origIdx)
            : originalQueue;
      }
      commitQueueUpdate(
        {
          queue: nextQueue,
          queueIndex: nextIndex,
          originalQueue: nextOriginalQueue,
        },
        nextQueue,
        nextIndex,
      );
    },
    insertQueueItemAt: (track, index) => {
      const { queue, originalQueue, queueIndex, shuffle } = get();
      const clamped = Math.max(0, Math.min(queue.length, index));
      const nextQueue = [...queue];
      nextQueue.splice(clamped, 0, track);
      const nextIndex = clamped <= queueIndex ? queueIndex + 1 : queueIndex;
      const nextOriginalQueue = !shuffle
        ? nextQueue
        : originalQueue.some((t) => t.videoId === track.videoId)
          ? originalQueue
          : [...originalQueue, track];
      commitQueueUpdate(
        {
          queue: nextQueue,
          queueIndex: nextIndex,
          originalQueue: nextOriginalQueue,
        },
        nextQueue,
        nextIndex,
      );
    },
    reorderQueue: (fromIndex, toIndex) => {
      const { queue, queueIndex, shuffle } = get();
      const reordered = applyQueueReorder(
        queue,
        queueIndex,
        fromIndex,
        toIndex,
      );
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
      if (queue.length === 0) {
        set({ shuffle: !shuffle });
        return;
      }
      const current = queue[queueIndex];
      if (!shuffle) {
        const shuffled = shufflePreservingCurrent(queue, queueIndex);
        commitQueueUpdate(
          { shuffle: true, queue: shuffled, queueIndex: 0 },
          shuffled,
          0,
        );
      } else {
        const restored = originalQueue.length > 0 ? originalQueue : queue;
        const idx = current
          ? Math.max(
              0,
              restored.findIndex((t) => t.videoId === current.videoId),
            )
          : 0;
        commitQueueUpdate(
          { shuffle: false, queue: restored, queueIndex: idx },
          restored,
          idx,
        );
      }
    },
    cycleRepeatMode: () => {
      const current = get().repeatMode;
      const next: RepeatMode =
        current === "off" ? "all" : current === "all" ? "one" : "off";
      playbackController.setRepeatMode(next);
      set({ repeatMode: next });
      const { queue, queueIndex } = get();
      void playbackController.syncUpcomingSlots(
        buildUpcomingItems(queue, queueIndex, next),
        useLibraryStore.getState().quality,
      );
    },
    setPlaybackRate: (rate) => {
      playbackController.setPlaybackRate(rate);
      set({ playbackRate: rate });
    },
    setSleepTimer: (minutes) => {
      clearSleepTimerState();
      if (!minutes || minutes <= 0) return;
      const endsAt = Date.now() + minutes * 60_000;
      set({ sleepTimerEndsAt: endsAt, sleepTimerMinutes: minutes });
      sleepTimerHandle = setTimeout(() => {
        playbackController.pause();
        set({
          isPlaying: false,
          sleepTimerEndsAt: null,
          sleepTimerMinutes: null,
        });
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
        if (controller.signal.aborted || lyricsAbortController !== controller)
          return;
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyrics: res, lyricsLoading: false });
        }
      } catch (err) {
        if (controller.signal.aborted || lyricsAbortController !== controller)
          return;
        if (!(err instanceof Error && err.name === "AbortError"))
          warnDev("playerStore.loadLyrics", err);
        if (get().currentTrack?.videoId === track.videoId) {
          set({ lyricsLoading: false });
        }
      }
    },
    startRadioFromTrack: async (seed, options = {}) => {
      const myRadioEpoch = ++radioEpoch;
      if (await isDeviceOffline()) {
        if (myRadioEpoch !== radioEpoch) return;
        set({ isResolving: false, offlineNotice: OFFLINE_STREAM_MESSAGE });
        return;
      }
      if (myRadioEpoch !== radioEpoch) return;
      set({ isResolving: true, playbackError: null });
      try {
        const radio = await fetchUpNextRadio(seed.videoId);
        if (myRadioEpoch !== radioEpoch) return;
        const deduped = [
          seed,
          ...radio.filter((t) => t.videoId !== seed.videoId),
        ];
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
        const offline = isNetworkError(err) || (await isDeviceOffline());
        if (myRadioEpoch !== radioEpoch) return;
        if (offline) {
          set({ isResolving: false, offlineNotice: OFFLINE_STREAM_MESSAGE });
          return;
        }
        set({
          isResolving: false,
          playbackError: toUserPlaybackError(err, false),
        });
      }
    },
    clearError: () => set({ playbackError: null }),
    clearOfflineNotice: () => set({ offlineNotice: null }),
  };
});
