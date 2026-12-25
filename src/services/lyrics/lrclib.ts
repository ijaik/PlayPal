import Constants from 'expo-constants';
import { createAbortError, fetchWithTimeout } from '@/lib/http';
import { fetchYtmLyrics } from '@/services/ytmusic/api';
import type { LyricsResult, Track } from '@/types/music';
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from './lrc-parser';
const LYRICS_USER_AGENT = `PlayPal/${Constants.expoConfig?.version ?? '1.0.0'} (https://github.com/ijaik/PlayPal)`;
const MAX_LYRICS_CACHE_ENTRIES = 60;
const DURATION_TOLERANCE_SEC = 10;
type LrcLibApiItem = {
  id: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
};
const LYRICS_CACHE = new Map<string, LyricsResult>();
function saveLyricsCache(videoId: string, result: LyricsResult): void {
  if (LYRICS_CACHE.has(videoId)) {
    LYRICS_CACHE.delete(videoId);
  } else if (LYRICS_CACHE.size >= MAX_LYRICS_CACHE_ENTRIES) {
    const oldestKey = LYRICS_CACHE.keys().next().value;
    if (oldestKey) {
      LYRICS_CACHE.delete(oldestKey);
    }
  }
  LYRICS_CACHE.set(videoId, result);
}
async function fetchLrcJson<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T | null> {
  let cleanup = () => {};
  try {
    if (signal?.aborted) throw createAbortError();
    const { response, dispose } = await fetchWithTimeout(url, {
      headers: { 'User-Agent': LYRICS_USER_AGENT },
      signal,
    });
    cleanup = dispose;
    if (!response.ok) return null;
    const json = (await response.json()) as T;
    if (signal?.aborted) throw createAbortError();
    return json;
  } catch {
    if (signal?.aborted) throw createAbortError();
    return null;
  } finally {
    cleanup();
  }
}
function selectBestSearchItem(
  items: LrcLibApiItem[],
  durationSec: number,
): LrcLibApiItem | undefined {
  const synced = items.filter((item) => Boolean(item.syncedLyrics));
  const withinTolerance = (arr: LrcLibApiItem[]) =>
    durationSec > 0
      ? arr.find(
          (item) =>
            typeof item.duration === 'number' &&
            Math.abs(item.duration - durationSec) <= DURATION_TOLERANCE_SEC,
        )
      : undefined;
  return (
    withinTolerance(synced) ??
    withinTolerance(items) ??
    synced[0] ??
    items[0]
  );
}
export async function fetchLyricsForTrack(
  track: Track,
  signal?: AbortSignal,
): Promise<LyricsResult> {
  if (signal?.aborted) throw createAbortError();
  const cached = LYRICS_CACHE.get(track.videoId);
  if (cached) return cached;
  const cleanTitle = cleanTrackTitleForLyrics(track.title);
  const rawArtist = cleanArtistForLyrics(track.artistNames).trim();
  const cleanArtist = /^unknown artist$/i.test(rawArtist) ? '' : rawArtist;
  if (cleanArtist) {
    const exactParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (track.durationSec > 0) {
      exactParams.set('duration', String(Math.round(track.durationSec)));
    }
    const exactData = await fetchLrcJson<LrcLibApiItem>(
      `https://lrclib.net/api/get?${exactParams.toString()}`,
      signal,
    );
    if (exactData) {
      const mapped = mapLrcResponse(track.videoId, exactData);
      if (mapped) {
        saveLyricsCache(track.videoId, mapped);
        return mapped;
      }
    }
  }
  if (signal?.aborted) throw createAbortError();
  const query = [cleanTitle, cleanArtist].filter(Boolean).join(' ').trim();
  const searchItems = query
    ? await fetchLrcJson<LrcLibApiItem[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
        signal,
      )
    : null;
  if (Array.isArray(searchItems) && searchItems.length > 0) {
    const best = selectBestSearchItem(searchItems, track.durationSec);
    if (best) {
      const mapped = mapLrcResponse(track.videoId, best);
      if (mapped) {
        saveLyricsCache(track.videoId, mapped);
        return mapped;
      }
    }
  }
  if (signal?.aborted) throw createAbortError();
  const ytmText = await fetchYtmLyrics(track.videoId, signal);
  if (signal?.aborted) throw createAbortError();
  if (ytmText) {
    const result: LyricsResult = {
      videoId: track.videoId,
      source: 'ytmusic',
      synced: false,
      lines: [],
      plainText: ytmText,
    };
    saveLyricsCache(track.videoId, result);
    return result;
  }
  return {
    videoId: track.videoId,
    source: 'none',
    synced: false,
    lines: [],
    plainText: '',
  };
}
function mapLrcResponse(videoId: string, item: LrcLibApiItem): LyricsResult | null {
  if (item.syncedLyrics) {
    const lines = parseLrc(item.syncedLyrics);
    if (lines.length > 0) {
      return {
        videoId,
        source: 'lrclib',
        synced: true,
        lines,
        plainText: item.plainLyrics || lines.map((l) => l.text).join('\n'),
      };
    }
  }
  if (item.plainLyrics) {
    return {
      videoId,
      source: 'lrclib',
      synced: false,
      lines: [],
      plainText: item.plainLyrics,
    };
  }
  return null;
}
