import type { StreamQualityPreference } from '@/types/music';
export const DEFAULT_STREAM_TTL_MS = 4 * 60 * 60 * 1000;
export type AudioCandidateFormat = {
  has_audio: boolean;
  has_video: boolean;
  mime_type: string;
  bitrate: number;
  content_length?: number;
  itag?: number;
  url?: string;
  signature_cipher?: string;
  cipher?: string;
};
export function extractUrlExpiryMs(url: string): number {
  try {
    const parsed = new URL(url);
    const expireSec = Number(parsed.searchParams.get('expire'));
    if (Number.isFinite(expireSec) && expireSec > 0) {
      return expireSec * 1000;
    }
  } catch {
    const match = /[?&]expire=(\d+)/.exec(url);
    if (match?.[1]) {
      const expireSec = Number(match[1]);
      if (Number.isFinite(expireSec) && expireSec > 0) {
        return expireSec * 1000;
      }
    }
  }
  return Date.now() + DEFAULT_STREAM_TTL_MS;
}
export function parseContentRangeTotal(header: string | null): number {
  if (!header) return 0;
  const match = /\/(\d+)$/.exec(header.trim());
  if (!match?.[1]) return 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
export function computeChunkByteRange(
  offset: number,
  chunkSize: number,
  totalBytes: number
): { start: number; end: number } {
  const safeOffset = Math.max(0, offset);
  const safeChunk = Math.max(1, chunkSize);
  const rawEnd = safeOffset + safeChunk - 1;
  const end = totalBytes > 0 ? Math.min(rawEnd, Math.max(safeOffset, totalBytes - 1)) : rawEnd;
  return { start: safeOffset, end };
}
function orderByQuality<T extends AudioCandidateFormat>(
  formats: T[],
  quality: StreamQualityPreference
): T[] {
  const sortedDesc = [...formats].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  if (sortedDesc.length <= 1 || quality === 'high') {
    return sortedDesc;
  }
  if (quality === 'saver') {
    const asc = [...sortedDesc].reverse();
    const minRecommended = asc.filter((f) => (f.bitrate ?? 0) >= 48_000);
    const tooLow = asc.filter((f) => (f.bitrate ?? 0) < 48_000);
    return [...minRecommended, ...tooLow];
  }
  const preferred =
    sortedDesc.find((f) => (f.bitrate ?? 0) <= 145_000 && (f.bitrate ?? 0) >= 80_000) ??
    sortedDesc[Math.floor(sortedDesc.length / 2)];
  if (!preferred) return sortedDesc;
  return [preferred, ...sortedDesc.filter((f) => f !== preferred)];
}
export function pickAudioFormat<T extends AudioCandidateFormat>(
  formats: T[],
  quality: StreamQualityPreference
): T | null {
  const audioOnly = formats.filter(
    (f) => f.has_audio && !f.has_video && Boolean(f.url || f.signature_cipher || f.cipher)
  );
  if (audioOnly.length === 0) {
    return null;
  }
  const mp4Audio = audioOnly.filter((f) => f.mime_type.includes('audio/mp4'));
  const pool = mp4Audio.length > 0 ? mp4Audio : audioOnly;
  return orderByQuality(pool, quality)[0] ?? null;
}
export function pickCandidateFormats<T extends AudioCandidateFormat>(
  adaptiveFormats: T[],
  progressiveFormats: T[],
  quality: StreamQualityPreference,
  preferProgressive = false
): T[] {
  const playableAdaptive = adaptiveFormats.filter(
    (f) => f.has_audio && !f.has_video && Boolean(f.url || f.signature_cipher || f.cipher)
  );
  const mp4Audio = orderByQuality(
    playableAdaptive.filter((f) => f.mime_type.includes('audio/mp4')),
    quality
  );
  const otherAudio = orderByQuality(
    playableAdaptive.filter((f) => !f.mime_type.includes('audio/mp4')),
    quality
  );
  const playableProgressive = orderByQuality(
    progressiveFormats.filter(
      (f) => f.has_audio && Boolean(f.url || f.signature_cipher || f.cipher)
    ),
    quality
  );
  const combined = preferProgressive
    ? [...playableProgressive, ...mp4Audio, ...otherAudio]
    : [...mp4Audio, ...otherAudio, ...playableProgressive];
  const seen = new Set<T>();
  return combined.filter((item) => {
    if (seen.has(item)) return false;
    seen.add(item);
    return true;
  });
}
