import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioStatus,
  type InterruptionMode,
} from "expo-audio";
import { AppState, type EventSubscription } from "react-native";
import { isExpoGoClient } from "@/lib/runtime";
import {
  classifyAudioInterruption,
  isPreResolvedStreamFresh,
  type InterruptionReason,
} from "@/services/audio/queueUtils";
import { pinCachedTrack } from "@/services/storage/audioCache";
import {
  bufferStreamToCache,
  cacheTrackAudio,
  evictCachedStream,
} from "@/services/storage/downloads";
import {
  clearCachedStream,
  resolveAudioStream,
} from "@/services/ytmusic/streamResolver";
import type {
  RepeatMode,
  ResolvedStream,
  StreamQualityPreference,
  Track,
} from "@/types/music";
import {
  acquireTransitionWakeLock,
  addAudioEnvironmentListener,
  isCallAudioActive,
  isExternalMediaActive,
  releaseTransitionWakeLock,
} from "../../../modules/newpipe-extractor/src/NewPipeExtractorModule";
type PlaybackStatusSnapshot = {
  playing: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
};
type PlaybackCallbacks = {
  onStatus: (status: PlaybackStatusSnapshot) => void;
  onTrackFinished: () => void;
  onError: (message: string) => void;
};
type GlobalAudioHolder = {
  owner: AudioPlaybackController;
  player: AudioPlayer;
  subscriptions: { remove: () => void }[];
};
type NativeAudioStatus = Omit<AudioStatus, "error"> & {
  error?: string | { message?: string } | null;
};
const ACTIVE_PLAYER_KEY = Symbol.for("playpal.activeAudioPlayer");
const PRELOAD_AHEAD_COUNT = 2;
const MAX_PRERESOLVED_STREAMS = 6;
const INTERRUPT_VERIFY_DELAY_MS = 350;
const INTERRUPT_ATTACH_WINDOW_MS = 1500;
const MEDIA_RESUME_DEBOUNCE_MS = 1300;
const CALL_END_RESUME_DELAY_MS = 500;
function getGlobalAudioStore(): Record<symbol, GlobalAudioHolder | undefined> {
  return globalThis as unknown as Record<symbol, GlobalAudioHolder | undefined>;
}
function releasePlayerResources(
  player: AudioPlayer,
  subscriptions: { remove: () => void }[],
): void {
  for (const sub of subscriptions) {
    try {
      sub.remove();
    } catch {}
  }
  try {
    player.pause();
    player.replace(null);
    player.clearLockScreenControls();
  } catch {}
  try {
    player.remove();
    player.release();
  } catch {}
}
function releaseOrphanedGlobalPlayer(owner?: AudioPlaybackController): void {
  const store = getGlobalAudioStore();
  const holder = store[ACTIVE_PLAYER_KEY];
  if (!holder) return;
  if (owner && holder.owner === owner) return;
  store[ACTIVE_PLAYER_KEY] = undefined;
  releasePlayerResources(holder.player, holder.subscriptions);
}
function toLockScreenMetadata(track: Track): AudioMetadata {
  return {
    title: track.title,
    artist: track.artistNames,
    albumTitle: track.album?.name ?? "PlayPal",
    artworkUrl: track.artworkUrl || undefined,
  };
}
function extractNativeError(status: NativeAudioStatus): string | null {
  if (!status.error) return null;
  if (typeof status.error === "string") return status.error;
  return status.error.message || "Unable to stream this track.";
}
class AudioPlaybackController {
  private player: AudioPlayer | null = null;
  private subscriptions: { remove: () => void }[] = [];
  private preResolvedStreams = new Map<string, ResolvedStream>();
  private preResolvedQuality: StreamQualityPreference = "high";
  private lockScreenBound = false;
  private appliedInterruptionMode: InterruptionMode | null = null;
  private notificationRequested = false;
  private playEpoch = 0;
  private bufferEpoch = 0;
  private sourceEpoch = 0;
  private callbacks: PlaybackCallbacks | null = null;
  private activeTrack: Track | null = null;
  private activeQuality: StreamQualityPreference = "high";
  private activeRepeatMode: RepeatMode = "off";
  private activePlaybackRate = 1;
  private activeIsOffline = false;
  private activeClientUsed: string | null = null;
  private activeStreamLabel = "";
  private failedClients = new Set<string>();
  private excludedMimePrefixes = new Set<string>();
  private cacheAttempts = 0;
  private cacheRequestedEpoch = 0;
  private pinnedVideoId: string | null = null;
  private handledFinishForEpoch = false;
  private userPaused = false;
  private lastKnownPlaying = false;
  private interruptedBy: InterruptionReason = "none";
  private externalPauseAt = 0;
  private interruptVerifyTimer: ReturnType<typeof setTimeout> | null = null;
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private envWatchersBound = false;
  private appStateSub: EventSubscription | null = null;
  setCallbacks(callbacks: PlaybackCallbacks): void {
    this.callbacks = callbacks;
    releaseOrphanedGlobalPlayer(this);
    this.ensureEnvironmentWatchers();
  }
  hasLoadedTrack(videoId?: string): boolean {
    if (!this.player || !this.activeTrack || this.sourceEpoch === 0)
      return false;
    return videoId ? this.activeTrack.videoId === videoId : true;
  }
  private applyEnvironmentState(
    callActive: boolean,
    externalMediaActive: boolean,
    canAttachInterrupt: boolean,
  ): boolean {
    if (!callActive && this.appliedInterruptionMode === "mixWithOthers") {
      void this.ensureAudioMode(true);
    }
    const reason = classifyAudioInterruption(callActive, externalMediaActive);
    if (reason !== "none") {
      this.clearResumeTimer();
      if (
        canAttachInterrupt &&
        !this.userPaused &&
        this.activeTrack &&
        !this.player?.playing
      ) {
        this.interruptedBy = reason;
      }
      return true;
    }
    if (
      this.interruptedBy !== "none" &&
      !this.userPaused &&
      !this.player?.playing
    ) {
      const delayMs =
        this.interruptedBy === "call"
          ? CALL_END_RESUME_DELAY_MS
          : MEDIA_RESUME_DEBOUNCE_MS;
      this.scheduleResume(delayMs, this.interruptedBy);
    }
    return false;
  }
  private ensureEnvironmentWatchers(): void {
    if (this.envWatchersBound) return;
    this.envWatchersBound = true;
    addAudioEnvironmentListener((env) => {
      const canAttach =
        (env.callActive && this.lastKnownPlaying) ||
        (!this.player?.playing &&
          Date.now() - this.externalPauseAt < INTERRUPT_ATTACH_WINDOW_MS);
      this.applyEnvironmentState(
        env.callActive,
        env.externalMediaActive,
        canAttach,
      );
    });
    this.appStateSub?.remove();
    this.appStateSub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const callActive = isCallAudioActive();
      if (!callActive && this.appliedInterruptionMode === "mixWithOthers") {
        void this.ensureAudioMode(true);
      }
      if (
        this.interruptedBy !== "none" &&
        !this.userPaused &&
        !this.player?.playing &&
        !callActive &&
        !isExternalMediaActive()
      ) {
        this.resumeAfterInterruption(this.interruptedBy);
      }
    });
  }
  private clearInterruptVerifyTimer(): void {
    if (this.interruptVerifyTimer) {
      clearTimeout(this.interruptVerifyTimer);
      this.interruptVerifyTimer = null;
    }
  }
  private clearResumeTimer(): void {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }
  private clearInterruptionTimers(): void {
    this.clearInterruptVerifyTimer();
    this.clearResumeTimer();
  }
  private scheduleResume(
    delayMs: number,
    expectedReason: Exclude<InterruptionReason, "none">,
  ): void {
    this.clearResumeTimer();
    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = null;
      this.resumeAfterInterruption(expectedReason);
    }, delayMs);
  }
  private verifyExternalInterruption(): void {
    this.clearInterruptVerifyTimer();
    if (this.userPaused || this.handledFinishForEpoch || this.player?.playing)
      return;
    if (
      this.applyEnvironmentState(
        isCallAudioActive(),
        isExternalMediaActive(),
        true,
      )
    ) {
      return;
    }
    this.interruptVerifyTimer = setTimeout(() => {
      this.interruptVerifyTimer = null;
      if (this.userPaused || this.handledFinishForEpoch || this.player?.playing)
        return;
      this.applyEnvironmentState(
        isCallAudioActive(),
        isExternalMediaActive(),
        true,
      );
    }, INTERRUPT_VERIFY_DELAY_MS);
  }
  private resumeAfterInterruption(expectedReason: InterruptionReason): void {
    this.clearInterruptionTimers();
    if (
      this.userPaused ||
      this.handledFinishForEpoch ||
      !this.player ||
      !this.activeTrack ||
      this.sourceEpoch === 0
    ) {
      return;
    }
    if (this.interruptedBy !== expectedReason) return;
    if (this.player.playing) {
      this.interruptedBy = "none";
      return;
    }
    if (isCallAudioActive() || isExternalMediaActive()) return;
    this.interruptedBy = "none";
    acquireTransitionWakeLock(6_000);
    const target = this.player;
    const expectedEpoch = this.sourceEpoch;
    void this.ensureAudioMode(true)
      .then(() => {
        if (
          this.player === target &&
          this.sourceEpoch === expectedEpoch &&
          !this.userPaused &&
          !target.playing
        ) {
          target.play();
        }
      })
      .catch(() => {
        releaseTransitionWakeLock();
      });
  }
  private async ensureAudioMode(forceCheck = false): Promise<void> {
    const expoGo = isExpoGoClient();
    const targetMode: InterruptionMode = isCallAudioActive()
      ? "mixWithOthers"
      : "doNotMixPersistent";
    if (!forceCheck && this.appliedInterruptionMode === targetMode) {
      return;
    }
    this.appliedInterruptionMode = targetMode;
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: !expoGo,
      interruptionMode: targetMode,
    });
    if (!expoGo && !this.notificationRequested) {
      this.notificationRequested = true;
      try {
        await requestNotificationPermissionsAsync();
      } catch {}
    }
  }
  private cachePreResolvedStream(
    videoId: string,
    resolved: ResolvedStream,
  ): void {
    this.preResolvedStreams.delete(videoId);
    this.preResolvedStreams.set(videoId, resolved);
    if (this.preResolvedStreams.size > MAX_PRERESOLVED_STREAMS) {
      const oldest = this.preResolvedStreams.keys().next().value;
      if (oldest) {
        this.preResolvedStreams.delete(oldest);
      }
    }
  }
  private async resolvePlayableStream(
    track: Track,
    quality: StreamQualityPreference,
  ): Promise<ResolvedStream> {
    const preResolved = this.preResolvedStreams.get(track.videoId);
    if (isPreResolvedStreamFresh(preResolved)) {
      this.preResolvedStreams.delete(track.videoId);
      return preResolved;
    }
    this.preResolvedStreams.delete(track.videoId);
    try {
      return await resolveAudioStream(track.videoId, quality);
    } catch {
      return bufferStreamToCache(track.videoId, quality);
    }
  }
  private setActiveMetadata(track: Track, resolved: ResolvedStream): void {
    this.activeTrack = track;
    this.activeIsOffline = resolved.isOffline;
    this.activeClientUsed = resolved.clientUsed;
    this.activeStreamLabel = `${resolved.clientUsed} · ${resolved.mimeType.split(";")[0]}`;
  }
  private resetRetryState(): void {
    this.failedClients.clear();
    this.excludedMimePrefixes.clear();
    this.cacheAttempts = 0;
    this.handledFinishForEpoch = false;
  }
  private ensurePlayer(): AudioPlayer {
    if (this.player) {
      return this.player;
    }
    releaseOrphanedGlobalPlayer(this);
    const player = createAudioPlayer(null, { updateInterval: 250 });
    const statusSub = player.addListener(
      "playbackStatusUpdate",
      (rawStatus) => {
        if (
          this.sourceEpoch === 0 ||
          this.sourceEpoch !== this.playEpoch ||
          this.player !== player
        ) {
          return;
        }
        const status = rawStatus as NativeAudioStatus;
        const errMsg = extractNativeError(status);
        if (errMsg) {
          releaseTransitionWakeLock();
          this.handleNativePlaybackError(errMsg);
          return;
        }
        if (status.playing) {
          releaseTransitionWakeLock();
          this.userPaused = false;
          this.interruptedBy = "none";
          this.clearInterruptionTimers();
          this.lastKnownPlaying = true;
          if (
            this.activeTrack &&
            !this.activeIsOffline &&
            this.cacheRequestedEpoch !== this.sourceEpoch
          ) {
            this.cacheRequestedEpoch = this.sourceEpoch;
            void cacheTrackAudio(this.activeTrack, this.activeQuality);
          }
        } else if (this.lastKnownPlaying && !status.isBuffering) {
          this.lastKnownPlaying = false;
          if (!status.didJustFinish && !this.userPaused) {
            this.externalPauseAt = Date.now();
            this.verifyExternalInterruption();
          }
        }
        this.callbacks?.onStatus({
          playing: status.playing,
          isBuffering: status.isBuffering,
          currentTime: status.currentTime,
          duration: status.duration,
        });
        if (status.didJustFinish && !this.handledFinishForEpoch) {
          this.handledFinishForEpoch = true;
          this.interruptedBy = "none";
          this.clearInterruptionTimers();
          acquireTransitionWakeLock(15_000);
          this.callbacks?.onTrackFinished();
        }
      },
    );
    this.player = player;
    this.subscriptions = [statusSub];
    this.lockScreenBound = false;
    getGlobalAudioStore()[ACTIVE_PLAYER_KEY] = {
      owner: this,
      player,
      subscriptions: this.subscriptions,
    };
    return player;
  }
  private syncLockScreen(player: AudioPlayer, track: Track): void {
    if (isExpoGoClient()) {
      return;
    }
    const metadata = toLockScreenMetadata(track);
    try {
      if (!this.lockScreenBound) {
        player.setActiveForLockScreen(true, metadata, {
          showSeekForward: true,
          showSeekBackward: true,
          seekForwardIntervalSeconds: 10,
          seekBackwardIntervalSeconds: 10,
        });
        this.lockScreenBound = true;
      } else {
        player.updateLockScreenMetadata(metadata);
      }
    } catch {}
  }
  private mountSource(
    track: Track,
    resolved: ResolvedStream,
    epoch: number,
  ): void {
    const player = this.ensurePlayer();
    this.sourceEpoch = epoch;
    this.lastKnownPlaying = false;
    if (this.pinnedVideoId && this.pinnedVideoId !== track.videoId) {
      void pinCachedTrack(this.pinnedVideoId, false);
    }
    this.pinnedVideoId = track.videoId;
    void pinCachedTrack(track.videoId, true);
    this.setActiveMetadata(track, resolved);
    if (resolved.clientUsed.endsWith("CACHE")) {
      this.cacheAttempts = 1;
    }
    player.replace({ uri: resolved.url });
    player.loop = this.activeRepeatMode === "one";
    if (this.activePlaybackRate !== 1) {
      player.setPlaybackRate(
        Math.min(2, Math.max(0.5, this.activePlaybackRate)),
      );
    }
    this.syncLockScreen(player, track);
    player.play();
  }
  private handleNativePlaybackError(errorMessage: string): void {
    const track = this.activeTrack;
    const epoch = this.playEpoch;
    if (track && !this.activeIsOffline) {
      this.preResolvedStreams.delete(track.videoId);
      if (this.activeClientUsed?.endsWith("CACHE")) {
        evictCachedStream(track.videoId);
      }
      const baseClient = this.activeClientUsed?.replace(/-CACHE$/, "");
      if (baseClient && baseClient !== "CACHE") {
        this.failedClients.add(baseClient);
      }
      if (this.activeStreamLabel.includes("video/mp4")) {
        this.excludedMimePrefixes.add("video/mp4");
      }
      if (this.failedClients.size < 4 || this.cacheAttempts < 2) {
        clearCachedStream(track.videoId);
        this.sourceEpoch = 0;
        this.player?.pause();
        void this.retryTrackFresh(
          track,
          this.activeQuality,
          epoch,
          errorMessage,
        );
        return;
      }
    }
    const suffix = this.activeStreamLabel ? ` (${this.activeStreamLabel})` : "";
    this.callbacks?.onError(`${errorMessage}${suffix}`);
  }
  private async retryTrackFresh(
    track: Track,
    quality: StreamQualityPreference,
    expectedEpoch: number,
    originalError: string,
  ): Promise<void> {
    try {
      await this.ensureAudioMode(true);
      if (expectedEpoch !== this.playEpoch) return;
      let resolved: ResolvedStream | null = null;
      if (this.failedClients.size < 4 && this.cacheAttempts === 0) {
        try {
          resolved = await resolveAudioStream(track.videoId, quality, {
            forceRefresh: true,
            skipOffline: true,
            excludeClients: [...this.failedClients],
            excludeMimePrefixes: [...this.excludedMimePrefixes],
          });
        } catch {
          resolved = null;
        }
      }
      if (expectedEpoch !== this.playEpoch) return;
      if (!resolved && this.cacheAttempts < 2) {
        this.cacheAttempts++;
        resolved = await bufferStreamToCache(
          track.videoId,
          quality,
          [...this.failedClients],
          [...this.excludedMimePrefixes],
        );
      }
      if (expectedEpoch !== this.playEpoch) return;
      if (!resolved) {
        releaseTransitionWakeLock();
        const suffix = this.activeStreamLabel
          ? ` (${this.activeStreamLabel})`
          : "";
        this.callbacks?.onError(`${originalError}${suffix}`);
        return;
      }
      this.mountSource(track, resolved, expectedEpoch);
    } catch (err) {
      if (expectedEpoch !== this.playEpoch) return;
      releaseTransitionWakeLock();
      const msg =
        err instanceof Error ? err.message : "Unable to stream this track.";
      this.callbacks?.onError(msg);
    }
  }
  async playTrack(
    track: Track,
    quality: StreamQualityPreference,
    upcomingTracks: { track: Track; queueIndex: number }[] = [],
  ): Promise<boolean> {
    this.ensureEnvironmentWatchers();
    this.activeQuality = quality;
    const epoch = ++this.playEpoch;
    this.userPaused = false;
    this.interruptedBy = "none";
    this.clearInterruptionTimers();
    this.sourceEpoch = 0;
    this.lastKnownPlaying = false;
    this.cacheRequestedEpoch = 0;
    this.activeTrack = track;
    this.resetRetryState();
    this.player?.pause();
    await this.ensureAudioMode(true);
    if (epoch !== this.playEpoch) return false;
    const resolved = await this.resolvePlayableStream(track, quality);
    if (epoch !== this.playEpoch) return false;
    this.mountSource(track, resolved, epoch);
    if (upcomingTracks.length > 0) {
      void this.syncUpcomingSlots(upcomingTracks, quality, epoch);
    }
    return true;
  }
  async syncUpcomingSlots(
    upcomingTracks: { track: Track; queueIndex: number }[],
    quality: StreamQualityPreference,
    expectedPlayEpoch = this.playEpoch,
  ): Promise<void> {
    if (expectedPlayEpoch !== this.playEpoch) return;
    if (this.preResolvedQuality !== quality) {
      this.preResolvedQuality = quality;
      this.preResolvedStreams.clear();
    }
    const syncEpoch = ++this.bufferEpoch;
    const targets = upcomingTracks.slice(0, PRELOAD_AHEAD_COUNT);
    for (const item of targets) {
      if (
        expectedPlayEpoch !== this.playEpoch ||
        syncEpoch !== this.bufferEpoch
      ) {
        return;
      }
      if (
        isPreResolvedStreamFresh(
          this.preResolvedStreams.get(item.track.videoId),
        )
      ) {
        continue;
      }
      try {
        const resolved = await resolveAudioStream(item.track.videoId, quality);
        if (
          expectedPlayEpoch !== this.playEpoch ||
          syncEpoch !== this.bufferEpoch
        ) {
          return;
        }
        this.cachePreResolvedStream(item.track.videoId, resolved);
      } catch {}
    }
  }
  play(): void {
    if (!this.player) return;
    this.userPaused = false;
    this.interruptedBy = "none";
    this.clearInterruptionTimers();
    const target = this.player;
    const expectedEpoch = this.sourceEpoch;
    void this.ensureAudioMode(true)
      .then(() => {
        if (
          this.player === target &&
          this.sourceEpoch === expectedEpoch &&
          !this.userPaused
        ) {
          target.play();
        }
      })
      .catch(() => {});
  }
  pause(): void {
    this.userPaused = true;
    this.interruptedBy = "none";
    this.clearInterruptionTimers();
    releaseTransitionWakeLock();
    this.player?.pause();
  }
  async seekTo(seconds: number): Promise<void> {
    if (!this.player) return;
    await this.player.seekTo(Math.max(0, seconds));
  }
  setRepeatMode(mode: RepeatMode): void {
    this.activeRepeatMode = mode;
    if (!this.player) return;
    this.player.loop = mode === "one";
  }
  setPlaybackRate(rate: number): void {
    const clamped = Math.min(2, Math.max(0.5, rate));
    this.activePlaybackRate = clamped;
    if (!this.player) return;
    this.player.setPlaybackRate(clamped);
  }
  stopAndClear(): void {
    this.playEpoch++;
    this.bufferEpoch++;
    this.sourceEpoch = 0;
    this.userPaused = true;
    this.lastKnownPlaying = false;
    this.interruptedBy = "none";
    this.clearInterruptionTimers();
    releaseTransitionWakeLock();
    this.preResolvedStreams.clear();
    if (this.pinnedVideoId) {
      void pinCachedTrack(this.pinnedVideoId, false);
      this.pinnedVideoId = null;
    }
    this.activeTrack = null;
    this.lockScreenBound = false;
    const current = this.player;
    const subs = this.subscriptions;
    this.player = null;
    this.subscriptions = [];
    getGlobalAudioStore()[ACTIVE_PLAYER_KEY] = undefined;
    if (current) {
      releasePlayerResources(current, subs);
    }
  }
}
export const playbackController = new AudioPlaybackController();
