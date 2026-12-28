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
import { isPreResolvedStreamFresh } from "@/services/audio/queue-utils";
import {
  removeCachedEntry,
  setPinnedCachedTrack,
} from "@/services/storage/audio-cache";
import {
  bufferStreamToCache,
  cacheTrackAudio,
  evictCachedStream,
  setActiveStreamUriProvider,
  setOnLocalAudioRemoved,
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
const MIN_PLAYBACK_RATE = 0.5;
const MAX_PLAYBACK_RATE = 2;
const MAX_FAILED_CLIENTS = 4;
const MAX_CACHE_ATTEMPTS = 2;
function clampPlaybackRate(rate: number): number {
  return Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, rate));
}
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
  private confirmedLocalIds = new Set<string>();
  private preResolvedQuality: StreamQualityPreference = "high";
  private lockScreenBound = false;
  private lastBoundLiked: boolean | null = null;
  private audioModeConfigured = false;
  private audioModeChain: Promise<void> = Promise.resolve();
  private notificationRequested = false;
  private playEpoch = 0;
  private bufferEpoch = 0;
  private sourceEpoch = 0;
  private pendingPlayEpoch = 0;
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
    setOnLocalAudioRemoved((videoId) => {
      if (videoId) this.confirmedLocalIds.delete(videoId);
      else this.confirmedLocalIds.clear();
    });
    setOnStreamingSessionReset(() => {
      this.preResolvedStreams.clear();
      this.confirmedLocalIds.clear();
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
  private ensureAudioMode(): Promise<void> {
    if (!this.notificationRequested) {
      this.notificationRequested = true;
      try {
        void requestNotificationPermissionsAsync().catch(() => {});
      } catch {}
    }
    if (this.audioModeConfigured) return this.audioModeChain;
    this.audioModeConfigured = true;
    const task = this.audioModeChain.then(async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: "doNotMixPersistent",
        });
      } catch (err) {
        this.audioModeConfigured = false;
        throw err;
      }
    });
    this.audioModeChain = task.catch(() => {});
    return task;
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
    const player = createAudioPlayer(null, { updateInterval: 500 });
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
          void this.handleNativePlaybackError(errMsg);
          return;
        }
        if (status.playing) this.pendingPlayEpoch = 0;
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
    this.lastBoundLiked = null;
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
        this.lastBoundLiked = this.activeTrackLiked;
      } else {
        player.updateLockScreenMetadata(metadata);
        if (this.lastBoundLiked !== this.activeTrackLiked) {
          player.updateLockScreenOptions(options);
          this.lastBoundLiked = this.activeTrackLiked;
        }
      }
    } catch {}
  }
  updateTrackLiked(videoId: string, isLiked: boolean): void {
    if (this.activeTrack?.videoId !== videoId) return;
    this.activeTrackLiked = isLiked;
    if (
      !this.player ||
      !this.lockScreenBound ||
      this.lastBoundLiked === isLiked
    )
      return;
    try {
      this.player.updateLockScreenOptions(buildLockScreenOptions(isLiked));
      this.lastBoundLiked = isLiked;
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
    if (resolved.clientUsed.endsWith("-CACHE")) {
      this.cacheAttempts = Math.max(this.cacheAttempts, 1);
    }
    player.replace({ uri: resolved.url });
    player.loop = this.activeRepeatMode === "one";
    if (this.activePlaybackRate !== 1) {
      player.setPlaybackRate(clampPlaybackRate(this.activePlaybackRate));
    }
    this.syncLockScreen(player, track);
    this.pendingPlayEpoch = epoch;
    player.play();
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
      this.confirmedLocalIds.delete(track.videoId);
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
      const canDirectRetry =
        this.failedClients.size < MAX_FAILED_CLIENTS &&
        this.cacheAttempts === 0;
      if (canDirectRetry || this.cacheAttempts < MAX_CACHE_ATTEMPTS) {
        clearCachedStream(track.videoId);
        this.player?.pause();
        void this.retryTrackFresh({
          track,
          quality: this.activeQuality,
          expectedEpoch: epoch,
          originalError: errorMessage,
        });
        return;
      }
    }
    const suffix = this.activeStreamLabel ? ` (${this.activeStreamLabel})` : "";
    this.callbacks?.onError(`${errorMessage}${suffix}`);
  }
  private async retryTrackFresh({
    track,
    quality,
    expectedEpoch,
    originalError,
  }: {
    track: Track;
    quality: StreamQualityPreference;
    expectedEpoch: number;
    originalError: string;
  }): Promise<void> {
    try {
      await this.ensureAudioMode();
      if (expectedEpoch !== this.playEpoch) return;
      let resolved: ResolvedStream | null = null;
      if (
        this.failedClients.size < MAX_FAILED_CLIENTS &&
        this.cacheAttempts === 0
      ) {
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
      if (!resolved && this.cacheAttempts < MAX_CACHE_ATTEMPTS) {
        this.cacheAttempts++;
        resolved = await bufferStreamToCache(track.videoId, quality, {
          excludeClients: [...this.failedClients],
          excludeMimePrefixes: [...this.excludedMimePrefixes],
        });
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
    options?: {
      upcomingTracks?: Track[];
      isLiked?: boolean;
    },
  ): Promise<boolean> {
    const upcomingTracks = options?.upcomingTracks ?? [];
    const isLiked = options?.isLiked ?? false;
    this.activeQuality = quality;
    const epoch = ++this.playEpoch;
    this.sourceEpoch = 0;
    this.pendingPlayEpoch = 0;
    this.cacheRequestedEpoch = 0;
    this.activeTrack = track;
    this.activeStreamUri = null;
    this.activeTrackLiked = isLiked;
    this.resetRetryState();
    this.player?.pause();
    let resolved: ResolvedStream;
    try {
      const [, stream] = await Promise.all([
        this.ensureAudioMode(),
        this.resolvePlayableStream(track, quality),
      ]);
      resolved = stream;
    } catch (err) {
      if (epoch === this.playEpoch) {
        this.activeStreamUri = null;
        try {
          this.player?.replace(null);
          this.player?.clearLockScreenControls();
        } catch {}
        this.lockScreenBound = false;
        this.lastBoundLiked = null;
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
      this.confirmedLocalIds.clear();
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
        this.confirmedLocalIds.has(track.videoId) ||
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
        if (resolved.url.startsWith("file://"))
          this.confirmedLocalIds.add(track.videoId);
        else this.cachePreResolvedStream(track.videoId, resolved);
      } catch {}
    }
  }
  play(): void {
    const target = this.player;
    if (!target || this.sourceEpoch === 0) return;
    const expectedEpoch = this.sourceEpoch;
    this.pendingPlayEpoch = expectedEpoch;
    const isStale = () =>
      this.player !== target ||
      this.sourceEpoch !== expectedEpoch ||
      this.pendingPlayEpoch !== expectedEpoch;
    const resume = async () => {
      if (isStale()) return;
      if (target.currentStatus?.playbackState === "ended") {
        try {
          await target.seekTo(0);
          this.handledFinishForEpoch = false;
        } catch {}
      }
      if (isStale()) return;
      target.play();
    };
    void this.ensureAudioMode()
      .then(resume)
      .catch(() => {
        if (isStale()) return;
        this.pendingPlayEpoch = 0;
      });
  }
  pause(): void {
    this.pendingPlayEpoch = 0;
    this.player?.pause();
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
    const clamped = clampPlaybackRate(rate);
    this.activePlaybackRate = clamped;
    if (!this.player) return;
    this.player.setPlaybackRate(clamped);
  }
}
export const playbackController = new AudioPlaybackController();
