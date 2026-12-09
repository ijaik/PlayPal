import type { LyricLine } from '@/types/music';

const TIMESTAMP_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

/**
 * Strips noisy YouTube tags like "(Official Video)", "[Lyrics]", "(From ...)", and "feat."
 * so LRCLIB fuzzy matching finds accurate synced lyrics.
 */
export function cleanTrackTitleForLyrics(rawTitle: string): string {
  return rawTitle
    .replace(
      /\((official\s*(music\s*)?(video|audio|lyric\s*video|visualizer)|lyrics?|audio|hd|4k|full\s*song|from\s*"[^"]*")\)/gi,
      ''
    )
    .replace(/\[(official\s*(music\s*)?(video|audio|lyric\s*video)|lyrics?|audio|hd|4k)\]/gi, '')
    .replace(/\((feat\.|ft\.)[^)]*\)/gi, '')
    .replace(/\s-\s(official\s*(video|audio)|lyric\s*video).*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanArtistForLyrics(rawArtist: string): string {
  return rawArtist
    .split(',')[0]
    .replace(/\s-\sTopic$/i, '')
    .trim();
}

/**
 * Parses standard LRC strings (supports multi-timestamp lines and 2/3-digit fractional seconds).
 */
export function parseLrc(lrcContent: string): LyricLine[] {
  if (!lrcContent) return [];

  const parsed: LyricLine[] = [];
  const rawLines = lrcContent.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const matches = [...rawLine.matchAll(TIMESTAMP_TAG_REGEX)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(TIMESTAMP_TAG_REGEX, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] ?? '0';
      const ms =
        fracRaw.length === 3
          ? parseInt(fracRaw, 10)
          : fracRaw.length === 2
            ? parseInt(fracRaw, 10) * 10
            : parseInt(fracRaw, 10) * 100;

      const timeMs = mins * 60_000 + secs * 1000 + ms;
      if (Number.isFinite(timeMs)) {
        parsed.push({ timeMs, text });
      }
    }
  }

  return parsed.sort((a, b) => a.timeMs - b.timeMs);
}
