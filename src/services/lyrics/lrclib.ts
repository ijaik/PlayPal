import { fetchYtmLyrics } from '@/services/ytmusic/api';
import type { LyricsResult, Track } from '@/types/music';

import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from './lrcParser';

export { cleanArtistForLyrics, cleanTrackTitleForLyrics, parseLrc };

const LYRICS_USER_AGENT = 'PlayPal/1.0.0 (https://github.com/playpal-music)';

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

export async function fetchLyricsForTrack(track: Track): Promise<LyricsResult> {
  const cached = LYRICS_CACHE.get(track.videoId);
  if (cached) return cached;

  const cleanTitle = cleanTrackTitleForLyrics(track.title);
  const cleanArtist = cleanArtistForLyrics(track.artistNames);

  // 1. Try exact LRCLIB /api/get
  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (track.durationSec > 0) {
      params.set('duration', String(Math.round(track.durationSec)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': LYRICS_USER_AGENT },
    });

    if (res.ok) {
      const data = (await res.json()) as LrcLibApiItem;
      const mapped = mapLrcResponse(track.videoId, data);
      if (mapped) {
        LYRICS_CACHE.set(track.videoId, mapped);
        return mapped;
      }
    }
  } catch {
    // Fall through to LRCLIB search
  }

  // 2. Try LRCLIB fuzzy /api/search
  try {
    const query = `${cleanTitle} ${cleanArtist}`.trim();
    const res = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': LYRICS_USER_AGENT } }
    );
    if (res.ok) {
      const items = (await res.json()) as LrcLibApiItem[];
      const syncedFirst = items.find((i) => Boolean(i.syncedLyrics)) ?? items[0];
      if (syncedFirst) {
        const mapped = mapLrcResponse(track.videoId, syncedFirst);
        if (mapped) {
          LYRICS_CACHE.set(track.videoId, mapped);
          return mapped;
        }
      }
    }
  } catch {
    // Fall through to YTM lyrics
  }

  // 3. Fallback to YouTube Music native lyrics (plain text)
  const ytmText = await fetchYtmLyrics(track.videoId);
  if (ytmText) {
    const result: LyricsResult = {
      videoId: track.videoId,
      source: 'ytmusic',
      synced: false,
      lines: [],
      plainText: ytmText,
    };
    LYRICS_CACHE.set(track.videoId, result);
    return result;
  }

  const empty: LyricsResult = {
    videoId: track.videoId,
    source: 'none',
    synced: false,
    lines: [],
    plainText: '',
  };
  LYRICS_CACHE.set(track.videoId, empty);
  return empty;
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
