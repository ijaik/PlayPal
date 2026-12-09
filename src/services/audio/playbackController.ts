import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';
import { isExpoGoClient } from '@/lib/runtime';
import { bufferStreamToCache } from '@/services/storage/downloads';
import { clearCachedStream, resolveAudioStream } from '@/services/ytmusic/streamResolver';
import type { RepeatMode, ResolvedStream, StreamQualityPreference, Track } from '@/types/music';
type PlaybackStatusSnapshot = Pick<
  AudioStatus,
  'playing' | 'isBuffering' | 'currentTime' | 'duration'
>;
type PlaybackCallbacks = {
  onStatus: (status: PlaybackStatusSnapshot) => void;
  onQueueExhausted: () => void;
  onError: (message: string) => void;
};
type GlobalAudioHolder = {
  owner: AudioPlaybackController;
  player: AudioPlayer;
  subscription: { remove: () => void };
};
const ACTIVE_PLAYER_KEY = Symbol.for('playpal.activeAudioPlayer');
function getGlobalAudioStore(): Record<symbol, GlobalAudioHolder | undefined> {
  return globalThis as unknown as Record<symbol, GlobalAudioHolder | undefined>;
}
function releaseOrphanedGlobalPlayer(owner?: AudioPlaybackController): void {
  const store = getGlobalAudioStore();
  const holder = store[ACTIVE_PLAYER_KEY];
  if (!holder) return;
  if (owner && holder.owner === owner) return;
  store[ACTIVE_PLAYER_KEY] = undefined;
  try {
    holder.subscription.remove();
  } catch {
  }
  try {
    holder.player.pause();
    holder.player.clearLockScreenControls();
  } catch {
  }
  try {
    holder.player.remove();
  } catch {
  }
}
function toLockScreenMetadata(track: Track): AudioMetadata {
  return {
    title: track.title,
    artist: track.artistNames,
    albumTitle: track.album?.name ?? 'PlayPal',
    artworkUrl: track.artworkUrl || undefined,
  };
}
class AudioPlaybackController {
  private player: AudioPlayer | null = null;
  private readyPromise: Promise<AudioPlayer> | null = null;
  private audioModeReady = false;
  private notificationRequested = false;
  private playEpoch = 0;
  private sourceEpoch = 0;
  private callbacks: PlaybackCallbacks | null = null;
  private activeTrack: Track | null = null;
  private activeQuality: StreamQualityPreference = 'high';
  private activeIsOffline = false;
  private activeClientUsed: string | null = null;
  private activeStreamLabel = '';
  private failedClients = new Set<string>();
  private retriedWithCache = false;
  private handledFinishForEpoch = false;
  setCallbacks(callbacks: PlaybackCallbacks): void {
    this.callbacks = callbacks;
    releaseOrphanedGlobalPlayer(this);
  }
  private ensureReady(): Promise<AudioPlayer> {
    if (this.player) {
      return Promise.resolve(this.player);
    }
    if (this.readyPromise) {
      return this.readyPromise;
    }
    this.readyPromise = (async () => {
      releaseOrphanedGlobalPlayer(this);
      const expoGo = isExpoGoClient();
      if (!this.audioModeReady) {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: !expoGo,
          interruptionMode: 'doNotMix',
        });
        this.audioModeReady = true;
      }
      if (!expoGo && !this.notificationRequested) {
        this.notificationRequested = true;
        try {
          await requestNotificationPermissionsAsync();
        } catch {
        }
      }
      const player = createAudioPlayer(null, { updateInterval: 250 });
      const subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (this.sourceEpoch === 0 || this.sourceEpoch !== this.playEpoch) {
          return;
        }
        if (status.error) {
          this.handleNativePlaybackError(status.error);
          return;
        }
        this.callbacks?.onStatus({
          playing: status.playing,
          isBuffering: status.isBuffering,
          currentTime: status.currentTime,
          duration: status.duration,
        });
        if (status.didJustFinish && !this.handledFinishForEpoch) {
          this.handledFinishForEpoch = true;
          this.callbacks?.onQueueExhausted();
        }
      });
      getGlobalAudioStore()[ACTIVE_PLAYER_KEY] = {
        owner: this,
        player,
        subscription,
      };
      this.player = player;
      return player;
    })().finally(() => {
      this.readyPromise = null;
    });
    return this.readyPromise;
  }
  private haltActiveNativeSource(): void {
    this.sourceEpoch = 0;
    if (!this.player) return;
    try {
      this.player.pause();
      this.player.replace(null);
    } catch {
    }
  }
  private applyResolvedSource(
    player: AudioPlayer,
    track: Track,
    resolved: ResolvedStream,
    epoch: number
  ): void {
    this.sourceEpoch = epoch;
    this.activeIsOffline = resolved.isOffline;
    this.activeClientUsed = resolved.clientUsed;
    this.activeStreamLabel = `${resolved.clientUsed} · ${resolved.mimeType.split(';')[0]}`;
    player.replace({
      uri: resolved.url,
      headers: resolved.headers,
      name: track.title,
    });
    this.activateLockScreen(player, track);
    player.play();
  }
  private handleNativePlaybackError(errorMessage: string): void {
    const track = this.activeTrack;
    const epoch = this.playEpoch;
    if (track && !this.activeIsOffline && !this.retriedWithCache) {
      if (this.activeClientUsed && !this.activeClientUsed.endsWith('CACHE')) {
        this.failedClients.add(this.activeClientUsed);
      }
      clearCachedStream(track.videoId);
      this.haltActiveNativeSource();
      void this.retryTrackFresh(track, this.activeQuality, epoch, errorMessage);
      return;
    }
    const suffix = this.activeStreamLabel ? ` (${this.activeStreamLabel})` : '';
    this.callbacks?.onError(`${errorMessage}${suffix}`);
  }
  private async retryTrackFresh(
    track: Track,
    quality: StreamQualityPreference,
    expectedEpoch: number,
    originalError: string
  ): Promise<void> {
    try {
      const player = await this.ensureReady();
      if (expectedEpoch !== this.playEpoch) return;
      let resolved: ResolvedStream | null = null;
      if (this.failedClients.size < 2) {
        try {
          resolved = await resolveAudioStream(track.videoId, quality, {
            forceRefresh: true,
            skipOffline: true,
            excludeClients: [...this.failedClients],
          });
        } catch {
          resolved = null;
        }
      }
      if (expectedEpoch !== this.playEpoch) return;
      if (!resolved && !this.retriedWithCache) {
        this.retriedWithCache = true;
        resolved = await bufferStreamToCache(track.videoId, quality);
      }
      if (expectedEpoch !== this.playEpoch) return;
      if (!resolved) {
        const suffix = this.activeStreamLabel ? ` (${this.activeStreamLabel})` : '';
        this.callbacks?.onError(`${originalError}${suffix}`);
        return;
      }
      this.applyResolvedSource(player, track, resolved, expectedEpoch);
    } catch (err) {
      if (expectedEpoch !== this.playEpoch) return;
      const msg = err instanceof Error ? err.message : 'Unable to stream this track.';
      this.callbacks?.onError(msg);
    }
  }
  private activateLockScreen(player: AudioPlayer, track: Track): void {
    if (isExpoGoClient()) {
      return;
    }
    try {
      player.setActiveForLockScreen(true, toLockScreenMetadata(track), {
        showNextTrack: true,
        showPreviousTrack: true,
      });
    } catch {
    }
  }
  async playTrack(
    track: Track,
    quality: StreamQualityPreference,
    nextTrack?: Track | null
  ): Promise<boolean> {
    const epoch = ++this.playEpoch;
    this.activeTrack = track;
    this.activeQuality = quality;
    this.activeIsOffline = false;
    this.activeClientUsed = null;
    this.activeStreamLabel = '';
    this.failedClients.clear();
    this.retriedWithCache = false;
    this.handledFinishForEpoch = false;
    this.haltActiveNativeSource();
    const player = await this.ensureReady();
    if (epoch !== this.playEpoch) return false;
    let resolved: ResolvedStream;
    try {
      resolved = await resolveAudioStream(track.videoId, quality);
    } catch {
      if (epoch !== this.playEpoch) return false;
      this.retriedWithCache = true;
      resolved = await bufferStreamToCache(track.videoId, quality);
    }
    if (epoch !== this.playEpoch) return false;
    this.applyResolvedSource(player, track, resolved, epoch);
    if (nextTrack) {
      void this.ensureNextPreloaded(nextTrack, quality, epoch);
    }
    return true;
  }
  async ensureNextPreloaded(
    nextTrack: Track,
    quality: StreamQualityPreference,
    expectedEpoch = this.playEpoch
  ): Promise<void> {
    try {
      if (expectedEpoch !== this.playEpoch) return;
      await resolveAudioStream(nextTrack.videoId, quality);
    } catch {
    }
  }
  play(): void {
    this.player?.play();
  }
  pause(): void {
    this.player?.pause();
  }
  async seekTo(seconds: number): Promise<void> {
    if (!this.player) return;
    await this.player.seekTo(Math.max(0, seconds));
  }
  setRepeatMode(mode: RepeatMode): void {
    if (!this.player) return;
    this.player.loop = mode === 'one';
  }
  setPlaybackRate(rate: number): void {
    if (!this.player) return;
    this.player.setPlaybackRate(Math.min(2, Math.max(0.5, rate)));
  }
  stopAndClear(): void {
    this.playEpoch++;
    this.activeTrack = null;
    this.haltActiveNativeSource();
    if (!this.player) return;
    if (!isExpoGoClient()) {
      try {
        this.player.clearLockScreenControls();
      } catch {
      }
    }
  }
}
export const playbackController = new AudioPlaybackController();
