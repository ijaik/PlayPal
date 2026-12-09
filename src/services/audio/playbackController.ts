import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';
import { Platform } from 'react-native';

import { isExpoGoClient } from '@/lib/runtime';
import { clearCachedStream, resolveAudioStream } from '@/services/ytmusic/streamResolver';
import type { RepeatMode, StreamQualityPreference, Track } from '@/types/music';

export type PlaybackStatusSnapshot = Pick<
  AudioStatus,
  'playing' | 'isBuffering' | 'currentTime' | 'duration'
>;

type PlaybackCallbacks = {
  onStatus: (status: PlaybackStatusSnapshot) => void;
  onNativeTrackChanged: (track: Track) => void;
  onQueueExhausted: () => void;
  onError: (message: string) => void;
};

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
  private audioModeReady = false;
  private notificationRequested = false;
  private playEpoch = 0;
  private callbacks: PlaybackCallbacks | null = null;
  private activeTrack: Track | null = null;
  private activeQuality: StreamQualityPreference = 'high';
  private activeIsOffline = false;
  private activeStreamLabel = '';
  private retriedCurrentTrack = false;
  private handledFinishForEpoch = false;

  setCallbacks(callbacks: PlaybackCallbacks): void {
    this.callbacks = callbacks;
  }

  private async ensureReady(): Promise<AudioPlayer> {
    const expoGo = isExpoGoClient();

    if (!this.audioModeReady) {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: !expoGo,
        interruptionMode: 'doNotMix',
      });
      this.audioModeReady = true;
    }

    if (!expoGo && Platform.OS === 'android' && !this.notificationRequested) {
      this.notificationRequested = true;
      try {
        await requestNotificationPermissionsAsync();
      } catch {
        // Non-fatal if user declines notifications
      }
    }

    if (!this.player) {
      // Use AudioPlayer rather than AudioPlaylist: Android AudioPlayer prepares MediaSource cleanly
      // and uses OkHttpDataSource instead of un-prepared DefaultDataSource queue items.
      const player = createAudioPlayer(null, { updateInterval: 250 });

      player.addListener('playbackStatusUpdate', (status) => {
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

      this.player = player;
    }

    return this.player;
  }

  private handleNativePlaybackError(errorMessage: string): void {
    const track = this.activeTrack;
    if (track && !this.activeIsOffline && !this.retriedCurrentTrack) {
      this.retriedCurrentTrack = true;
      const epoch = this.playEpoch;
      clearCachedStream(track.videoId);
      void this.retryTrackFresh(track, this.activeQuality, epoch);
      return;
    }

    const suffix = this.activeStreamLabel ? ` (${this.activeStreamLabel})` : '';
    this.callbacks?.onError(`${errorMessage}${suffix}`);
  }

  private async retryTrackFresh(
    track: Track,
    quality: StreamQualityPreference,
    expectedEpoch: number
  ): Promise<void> {
    try {
      const player = await this.ensureReady();
      const resolved = await resolveAudioStream(track.videoId, quality, { forceRefresh: true });
      if (expectedEpoch !== this.playEpoch) return;

      this.activeIsOffline = resolved.isOffline;
      this.activeStreamLabel = `${resolved.clientUsed} · ${resolved.mimeType.split(';')[0]}`;
      player.replace({
        uri: resolved.url,
        name: track.title,
      });
      this.activateLockScreen(player, track);
      player.play();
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
      // Lock-screen media service requires a development/production build
    }
  }

  async playTrack(
    track: Track,
    quality: StreamQualityPreference,
    nextTrack?: Track | null
  ): Promise<void> {
    const epoch = ++this.playEpoch;
    this.activeTrack = track;
    this.activeQuality = quality;
    this.retriedCurrentTrack = false;
    this.handledFinishForEpoch = false;

    const player = await this.ensureReady();
    const resolved = await resolveAudioStream(track.videoId, quality);
    if (epoch !== this.playEpoch) return;

    this.activeIsOffline = resolved.isOffline;
    this.activeStreamLabel = `${resolved.clientUsed} · ${resolved.mimeType.split(';')[0]}`;
    player.replace({
      uri: resolved.url,
      name: track.title,
    });
    this.activateLockScreen(player, track);
    player.play();

    if (nextTrack) {
      void this.ensureNextPreloaded(nextTrack, quality, epoch);
    }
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
      // Non-fatal: next track will resolve on skip if pre-warming fails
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
    if (!this.player) return;
    this.player.pause();
    if (!isExpoGoClient()) {
      try {
        this.player.clearLockScreenControls();
      } catch {
        // ignore if lock screen service unavailable
      }
    }
    this.player.replace(null);
  }
}

export const playbackController = new AudioPlaybackController();
