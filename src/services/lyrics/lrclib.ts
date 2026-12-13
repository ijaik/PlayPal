import { fetchWithTimeout } from '@/lib/http';
import { fetchYtmLyrics } from '@/services/ytmusic/api';
import type { LyricsResult, Track } from '@/types/music';
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from './lrc-parser';
export { cleanArtistForLyrics, cleanTrackTitleForLyrics, parseLrc };
const LYRICS_USER_AGENT = 'PlayPal/1.0.0 (https://github.com/playpal-music)';
const MAX_LYRICS_CACHE_ENTRIES = 60;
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
    const { response, dispose } = await fetchWithTimeout(url, {
      headers: { 'User-Agent': LYRICS_USER_AGENT },
      signal,
    });
    cleanup = dispose;
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    cleanup();
  }
}
export async function fetchLyricsForTrack(
  track: Track,
  signal?: AbortSignal,
): Promise<LyricsResult> {
  const cached = LYRICS_CACHE.get(track.videoId);
  if (cached) return cached;
  const cleanTitle = cleanTrackTitleForLyrics(track.title);
  const cleanArtist = cleanArtistForLyrics(track.artistNames);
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
  if (signal?.aborted) {
    throw new Error('Aborted');
  }
  const query = `${cleanTitle} ${cleanArtist}`.trim();
  const searchItems = await fetchLrcJson<LrcLibApiItem[]>(
    `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
    signal,
  );
  if (Array.isArray(searchItems) && searchItems.length > 0) {
    const syncedFirst = searchItems.find((i) => Boolean(i.syncedLyrics)) ?? searchItems[0];
    if (syncedFirst) {
      const mapped = mapLrcResponse(track.videoId, syncedFirst);
      if (mapped) {
        saveLyricsCache(track.videoId, mapped);
        return mapped;
      }
    }
  }
  if (signal?.aborted) {
    throw new Error('Aborted');
  }
  const ytmText = await fetchYtmLyrics(track.videoId);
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
