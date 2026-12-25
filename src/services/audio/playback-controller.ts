import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioStatus,
} from "expo-audio";
import {
  getErrorCode,
  isDeviceOffline,
  isNetworkError,
  OFFLINE_STREAM_MESSAGE,
  OfflineNetworkError,
  toUserPlaybackError,
} from "@/lib/network";
import {
  isPreResolvedStreamFresh,
  shouldRetryPlayInMixMode,
  type PlayInterruptionMode,
} from "@/services/audio/queue-utils";
import {
  removeCachedEntry,
  setPinnedCachedTrack,
} from "@/services/storage/audio-cache";
import {
  bufferStreamToCache,
  cacheTrackAudio,
  evictCachedStream,
  setActiveStreamUriProvider,
} from "@/services/storage/downloads";
import {
  clearCachedStream,
  resolveAudioStream,
  setOnStreamingSessionReset,
} from "@/services/ytmusic/stream-resolver";
import type {
  RepeatMode,
  ResolvedStream,
  StreamQualityPreference,
  Track,
} from "@/types/music";
type PlaybackStatusSnapshot = {
  playing: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
};
type PlaybackCallbacks = {
  onStatus: (status: PlaybackStatusSnapshot) => void;
  onTrackFinished: () => void;
  onError: (message: string, isOffline?: boolean) => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onToggleLike: () => void;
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
function buildLockScreenOptions(isLiked: boolean) {
  return {
    showNextTrack: true,
    showPreviousTrack: true,
    showSeekForward: false,
    showSeekBackward: false,
    showLike: true,
    isLiked,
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
  private audioModeConfigured = false;
  private audioModeEpoch = 0;
  private audioModeChain: Promise<void> = Promise.resolve();
  private interruptionMode: PlayInterruptionMode = "doNotMixPersistent";
  private notificationRequested = false;
  private playEpoch = 0;
  private bufferEpoch = 0;
  private sourceEpoch = 0;
  private pendingPlayEpoch = 0;
  private mixRetryEpoch = 0;
  private playVerifyTimer: ReturnType<typeof setTimeout> | null = null;
  private callbacks: PlaybackCallbacks | null = null;
  private activeTrack: Track | null = null;
  private activeStreamUri: string | null = null;
  private activeTrackLiked = false;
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
  private handledFinishForEpoch = false;
  setCallbacks(callbacks: PlaybackCallbacks): void {
    this.callbacks = callbacks;
    setActiveStreamUriProvider(() => this.activeStreamUri);
    setOnStreamingSessionReset(() => {
      this.preResolvedStreams.clear();
    });
    releaseOrphanedGlobalPlayer(this);
  }
  hasLoadedTrack(videoId?: string): boolean {
    if (!this.player || !this.activeTrack || this.sourceEpoch === 0) {
      return false;
    }
    try {
      if (this.player.currentStatus?.playbackState === "idle") {
        return false;
      }
    } catch {}
    return videoId ? this.activeTrack.videoId === videoId : true;
  }
  private clearPlayVerifyTimer(): void {
    if (this.playVerifyTimer) {
      clearTimeout(this.playVerifyTimer);
      this.playVerifyTimer = null;
    }
  }
  private emitStatusSnapshot(player: AudioPlayer): void {
    try {
      const status = player.currentStatus;
      this.callbacks?.onStatus({
        playing: status.playing,
        isBuffering: status.isBuffering,
        currentTime: status.currentTime,
        duration: status.duration,
      });
    } catch {}
  }
  private ensureAudioMode(
    mode: PlayInterruptionMode = this.interruptionMode,
  ): Promise<void> {
    const prevMode = this.interruptionMode;
    const needsUpdate = !this.audioModeConfigured || prevMode !== mode;
    const modeEpoch = needsUpdate ? ++this.audioModeEpoch : this.audioModeEpoch;
    if (needsUpdate) {
      this.interruptionMode = mode;
      this.audioModeConfigured = true;
    }
    const task = this.audioModeChain.then(async () => {
      if (needsUpdate && modeEpoch === this.audioModeEpoch) {
        try {
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: mode,
          });
        } catch (err) {
          if (modeEpoch === this.audioModeEpoch) {
            this.interruptionMode = prevMode;
            this.audioModeConfigured = false;
          }
          throw err;
        }
      }
      if (!this.notificationRequested) {
        this.notificationRequested = true;
        try {
          await requestNotificationPermissionsAsync();
        } catch {}
      }
    });
    this.audioModeChain = task.catch(() => {});
    return task;
  }
  private async retryPlayInMixMode(
    player: AudioPlayer,
    expectedEpoch: number,
  ): Promise<void> {
    if (
      this.player !== player ||
      this.sourceEpoch !== expectedEpoch ||
      this.pendingPlayEpoch !== expectedEpoch ||
      this.mixRetryEpoch === expectedEpoch
    ) {
      return;
    }
    this.mixRetryEpoch = expectedEpoch;
    this.clearPlayVerifyTimer();
    try {
      await this.ensureAudioMode("mixWithOthers");
      if (
        this.player !== player ||
        this.sourceEpoch !== expectedEpoch ||
        this.pendingPlayEpoch !== expectedEpoch
      ) {
        return;
      }
      player.play();
      this.playVerifyTimer = setTimeout(() => {
        this.playVerifyTimer = null;
        if (
          this.player !== player ||
          this.sourceEpoch !== expectedEpoch ||
          this.pendingPlayEpoch !== expectedEpoch
        ) {
          return;
        }
        let status: AudioPlayer["currentStatus"];
        try {
          status = player.currentStatus;
        } catch {
          return;
        }
        if (status.playing || status.isBuffering) return;
        this.pendingPlayEpoch = 0;
        this.emitStatusSnapshot(player);
        this.callbacks?.onError(
          "Audio playback was blocked by the active call on this device.",
        );
      }, 220);
    } catch {
      if (
        this.player !== player ||
        this.sourceEpoch !== expectedEpoch ||
        this.pendingPlayEpoch !== expectedEpoch
      )
        return;
      this.pendingPlayEpoch = 0;
      void this.ensureAudioMode("doNotMixPersistent").catch(() => {});
      this.emitStatusSnapshot(player);
    }
  }
  private scheduleMixFallbackCheck(
    player: AudioPlayer,
    expectedEpoch: number,
  ): void {
    this.clearPlayVerifyTimer();
    this.playVerifyTimer = setTimeout(() => {
      this.playVerifyTimer = null;
      if (
        this.player !== player ||
        this.sourceEpoch !== expectedEpoch ||
        this.pendingPlayEpoch !== expectedEpoch
      ) {
        return;
      }
      let status: AudioPlayer["currentStatus"];
      try {
        status = player.currentStatus;
      } catch {
        return;
      }
      if (status.playing) {
        this.pendingPlayEpoch = 0;
        return;
      }
      if (
        shouldRetryPlayInMixMode({
          pendingPlay: true,
          interruptionMode: this.interruptionMode,
          playing: status.playing,
          isBuffering: status.isBuffering,
          isLoaded: status.isLoaded,
          didJustFinish: status.didJustFinish,
        })
      ) {
        void this.retryPlayInMixMode(player, expectedEpoch);
        return;
      }
      if (!status.isBuffering && status.playbackState === "idle") {
        this.pendingPlayEpoch = 0;
        this.emitStatusSnapshot(player);
      }
    }, 180);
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
    if (this.preResolvedQuality !== quality) {
      this.preResolvedQuality = quality;
      this.preResolvedStreams.clear();
    }
    const preResolved = this.preResolvedStreams.get(track.videoId);
    if (isPreResolvedStreamFresh(preResolved)) {
      this.preResolvedStreams.delete(track.videoId);
      if (preResolved.url.startsWith("file://") || !(await isDeviceOffline())) {
        return preResolved;
      }
      throw new OfflineNetworkError();
    }
    this.preResolvedStreams.delete(track.videoId);
    try {
      return await resolveAudioStream(track.videoId, quality);
    } catch (err) {
      if (isNetworkError(err) || (await isDeviceOffline()))
        throw new OfflineNetworkError();
      const code = getErrorCode(err);
      if (
        code === "ERR_CONTENT_UNAVAILABLE" ||
        code === "ERR_RECAPTCHA_429" ||
        (err instanceof Error &&
          err.message.includes("no playable NewPipe formats"))
      )
        throw err;
      try {
        return await bufferStreamToCache(track.videoId, quality);
      } catch (cacheErr) {
        if (isNetworkError(cacheErr) || (await isDeviceOffline())) {
          throw new OfflineNetworkError();
        }
        throw cacheErr;
      }
    }
  }
  private setActiveMetadata(track: Track, resolved: ResolvedStream): void {
    this.activeTrack = track;
    this.activeStreamUri = resolved.url;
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
          this.pendingPlayEpoch = 0;
          this.clearPlayVerifyTimer();
          void this.handleNativePlaybackError(errMsg);
          return;
        }
        if (status.playing) {
          this.pendingPlayEpoch = 0;
          this.clearPlayVerifyTimer();
        } else if (
          shouldRetryPlayInMixMode({
            pendingPlay: this.pendingPlayEpoch === this.sourceEpoch,
            interruptionMode: this.interruptionMode,
            playing: status.playing,
            isBuffering: status.isBuffering,
            isLoaded: status.isLoaded,
            didJustFinish: status.didJustFinish,
          })
        ) {
          void this.retryPlayInMixMode(player, this.sourceEpoch);
        }
        if (
          status.playing &&
          this.activeTrack &&
          !this.activeIsOffline &&
          this.cacheRequestedEpoch !== this.sourceEpoch
        ) {
          this.cacheRequestedEpoch = this.sourceEpoch;
          void cacheTrackAudio(this.activeTrack, this.activeQuality);
        }
        this.callbacks?.onStatus({
          playing: status.playing,
          isBuffering: status.isBuffering,
          currentTime: status.currentTime,
          duration: status.duration,
        });
        if (status.didJustFinish && !this.handledFinishForEpoch) {
          this.handledFinishForEpoch = true;
          this.callbacks?.onTrackFinished();
        }
      },
    );
    const nextSub = player.addListener("nextTrack", () => {
      if (this.player === player && this.activeTrack) {
        this.callbacks?.onNextTrack();
      }
    });
    const prevSub = player.addListener("previousTrack", () => {
      if (this.player === player && this.activeTrack) {
        this.callbacks?.onPreviousTrack();
      }
    });
    const likeSub = player.addListener("toggleLike", () => {
      if (this.player === player && this.activeTrack) {
        this.callbacks?.onToggleLike();
      }
    });
    this.player = player;
    this.subscriptions = [statusSub, nextSub, prevSub, likeSub];
    this.lockScreenBound = false;
    getGlobalAudioStore()[ACTIVE_PLAYER_KEY] = {
      owner: this,
      player,
      subscriptions: this.subscriptions,
    };
    return player;
  }
  private syncLockScreen(player: AudioPlayer, track: Track): void {
    const metadata = toLockScreenMetadata(track);
    const options = buildLockScreenOptions(this.activeTrackLiked);
    try {
      if (!this.lockScreenBound) {
        player.setActiveForLockScreen(true, metadata, options);
        this.lockScreenBound = true;
      } else {
        player.updateLockScreenMetadata(metadata);
        player.updateLockScreenOptions(options);
      }
    } catch {}
  }
  updateTrackLiked(videoId: string, isLiked: boolean): void {
    if (this.activeTrack?.videoId !== videoId) return;
    this.activeTrackLiked = isLiked;
    if (!this.player || !this.lockScreenBound) return;
    try {
      this.player.updateLockScreenOptions(buildLockScreenOptions(isLiked));
    } catch {}
  }
  private mountSource(
    track: Track,
    resolved: ResolvedStream,
    epoch: number,
  ): void {
    const player = this.ensurePlayer();
    this.sourceEpoch = epoch;
    setPinnedCachedTrack(track.videoId);
    this.setActiveMetadata(track, resolved);
    if (resolved.clientUsed.endsWith("CACHE")) {
      this.cacheAttempts = Math.max(this.cacheAttempts, 1);
    }
    player.replace({ uri: resolved.url });
    player.loop = this.activeRepeatMode === "one";
    if (this.activePlaybackRate !== 1) {
      player.setPlaybackRate(
        Math.min(2, Math.max(0.5, this.activePlaybackRate)),
      );
    }
    this.syncLockScreen(player, track);
    this.pendingPlayEpoch = epoch;
    this.mixRetryEpoch = 0;
    player.play();
    this.scheduleMixFallbackCheck(player, epoch);
  }
  private async handleNativePlaybackError(errorMessage: string): Promise<void> {
    const track = this.activeTrack;
    const epoch = this.playEpoch;
    if (track && !this.activeIsOffline) {
      this.sourceEpoch = 0;
      if (await isDeviceOffline()) {
        if (epoch !== this.playEpoch) return;
        this.player?.pause();
        this.callbacks?.onError(OFFLINE_STREAM_MESSAGE, true);
        return;
      }
      this.preResolvedStreams.delete(track.videoId);
      if (this.activeClientUsed?.endsWith("CACHE")) {
        evictCachedStream(track.videoId);
        if (this.activeClientUsed === "CACHE") {
          await removeCachedEntry(track.videoId);
          if (epoch !== this.playEpoch) return;
        }
      }
      const baseClient = this.activeClientUsed?.replace(/-CACHE$/, "");
      if (baseClient && baseClient !== "CACHE")
        this.failedClients.add(baseClient);
      if (this.activeStreamLabel.includes("video/mp4"))
        this.excludedMimePrefixes.add("video/mp4");
      if (this.failedClients.size < 4 || this.cacheAttempts < 2) {
        clearCachedStream(track.videoId);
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
      await this.ensureAudioMode("doNotMixPersistent");
      if (expectedEpoch !== this.playEpoch) return;
      let resolved: ResolvedStream | null = null;
      if (this.failedClients.size < 4 && this.cacheAttempts === 0) {
        try {
          resolved = await resolveAudioStream(track.videoId, quality, {
            forceRefresh: true,
            skipOffline: true,
            skipCache: true,
            excludeClients: [...this.failedClients],
            excludeMimePrefixes: [...this.excludedMimePrefixes],
          });
        } catch (err) {
          if (isNetworkError(err) || (await isDeviceOffline())) {
            throw new OfflineNetworkError();
          }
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
        const suffix = this.activeStreamLabel
          ? ` (${this.activeStreamLabel})`
          : "";
        this.callbacks?.onError(`${originalError}${suffix}`);
        return;
      }
      this.mountSource(track, resolved, expectedEpoch);
    } catch (err) {
      if (expectedEpoch !== this.playEpoch) return;
      const offline = isNetworkError(err) || (await isDeviceOffline());
      this.callbacks?.onError(toUserPlaybackError(err, offline), offline);
    }
  }
  async playTrack(
    track: Track,
    quality: StreamQualityPreference,
    upcomingTracks: Track[] = [],
    isLiked = false,
  ): Promise<boolean> {
    this.activeQuality = quality;
    const epoch = ++this.playEpoch;
    this.sourceEpoch = 0;
    this.pendingPlayEpoch = 0;
    this.mixRetryEpoch = 0;
    this.clearPlayVerifyTimer();
    this.cacheRequestedEpoch = 0;
    this.activeTrack = track;
    this.activeStreamUri = null;
    this.activeTrackLiked = isLiked;
    this.resetRetryState();
    this.player?.pause();
    await this.ensureAudioMode("doNotMixPersistent");
    if (epoch !== this.playEpoch) return false;
    let resolved: ResolvedStream;
    try {
      resolved = await this.resolvePlayableStream(track, quality);
    } catch (err) {
      if (epoch === this.playEpoch) {
        this.activeStreamUri = null;
        try {
          this.player?.replace(null);
          this.player?.clearLockScreenControls();
        } catch {}
        this.lockScreenBound = false;
      }
      throw err;
    }
    if (epoch !== this.playEpoch) return false;
    this.mountSource(track, resolved, epoch);
    if (upcomingTracks.length > 0) {
      void this.syncUpcomingSlots(upcomingTracks, quality, epoch);
    }
    return true;
  }
  async syncUpcomingSlots(
    upcomingTracks: Track[],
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
    for (const track of targets) {
      if (
        expectedPlayEpoch !== this.playEpoch ||
        syncEpoch !== this.bufferEpoch
      ) {
        return;
      }
      if (
        isPreResolvedStreamFresh(this.preResolvedStreams.get(track.videoId))
      ) {
        continue;
      }
      try {
        const resolved = await resolveAudioStream(track.videoId, quality);
        if (
          expectedPlayEpoch !== this.playEpoch ||
          syncEpoch !== this.bufferEpoch
        ) {
          return;
        }
        if (!resolved.url.startsWith("file://"))
          this.cachePreResolvedStream(track.videoId, resolved);
      } catch {}
    }
  }
  play(): void {
    const target = this.player;
    if (!target || this.sourceEpoch === 0) return;
    const expectedEpoch = this.sourceEpoch;
    this.pendingPlayEpoch = expectedEpoch;
    this.mixRetryEpoch = 0;
    this.clearPlayVerifyTimer();
    void this.ensureAudioMode("doNotMixPersistent")
      .then(async () => {
        if (
          this.player !== target ||
          this.sourceEpoch !== expectedEpoch ||
          this.pendingPlayEpoch !== expectedEpoch
        ) {
          return;
        }
        if (target.currentStatus?.playbackState === "ended") {
          try {
            await target.seekTo(0);
            this.handledFinishForEpoch = false;
          } catch {}
        }
        if (
          this.player !== target ||
          this.sourceEpoch !== expectedEpoch ||
          this.pendingPlayEpoch !== expectedEpoch
        ) {
          return;
        }
        target.play();
        this.scheduleMixFallbackCheck(target, expectedEpoch);
      })
      .catch(() => {
        if (
          this.player !== target ||
          this.sourceEpoch !== expectedEpoch ||
          this.pendingPlayEpoch !== expectedEpoch
        )
          return;
        this.pendingPlayEpoch = 0;
      });
  }
  pause(): void {
    this.pendingPlayEpoch = 0;
    this.mixRetryEpoch = 0;
    this.clearPlayVerifyTimer();
    this.player?.pause();
    if (this.interruptionMode !== "doNotMixPersistent") {
      void this.ensureAudioMode("doNotMixPersistent").catch(() => {});
    }
  }
  async seekTo(seconds: number): Promise<void> {
    if (!this.player) return;
    this.handledFinishForEpoch = false;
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
}
export const playbackController = new AudioPlaybackController();
