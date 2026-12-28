import type { StreamQualityPreference } from "@/types/music";
const DEFAULT_STREAM_TTL_MS = 4 * 60 * 60 * 1000;
const SAVER_MIN_BITRATE = 48_000;
const MEDIUM_MIN_BITRATE = 80_000;
const MEDIUM_MAX_BITRATE = 145_000;
export type AudioCandidateFormat = {
  has_audio: boolean;
  has_video: boolean;
  mime_type: string;
  bitrate: number;
  content_length?: number;
  itag?: number;
  url?: string;
  isOriginalTrack?: boolean;
};
export function extractUrlExpiryMs(url: string): number {
  try {
    const parsed = new URL(url);
    const expireSec = Number(parsed.searchParams.get("expire"));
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
  totalBytes: number,
): { start: number; end: number } {
  const safeOffset = Math.max(0, offset);
  const safeChunk = Math.max(1, chunkSize);
  const rawEnd = safeOffset + safeChunk - 1;
  const end =
    totalBytes > 0
      ? Math.min(rawEnd, Math.max(safeOffset, totalBytes - 1))
      : rawEnd;
  return { start: safeOffset, end };
}
function orderByQuality<T extends AudioCandidateFormat>(
  formats: T[],
  quality: StreamQualityPreference,
): T[] {
  const sortedDesc = [...formats].sort(
    (a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0),
  );
  if (sortedDesc.length <= 1 || quality === "high") {
    return sortedDesc;
  }
  if (quality === "saver") {
    const asc = sortedDesc.toReversed();
    const minRecommended = asc.filter(
      (f) => (f.bitrate ?? 0) >= SAVER_MIN_BITRATE,
    );
    const tooLow = asc.filter((f) => (f.bitrate ?? 0) < SAVER_MIN_BITRATE);
    return [...minRecommended, ...tooLow];
  }
  const preferred =
    sortedDesc.find(
      (f) =>
        (f.bitrate ?? 0) <= MEDIUM_MAX_BITRATE &&
        (f.bitrate ?? 0) >= MEDIUM_MIN_BITRATE,
    ) ?? sortedDesc[Math.floor(sortedDesc.length / 2)];
  if (!preferred) return sortedDesc;
  return [preferred, ...sortedDesc.filter((f) => f !== preferred)];
}
export function hasValidMediaHeader(
  bytes: Uint8Array,
  mimeType: string,
): boolean {
  if (mimeType.includes("webm") || mimeType.includes("opus")) {
    return (
      bytes.byteLength >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }
  if (bytes.byteLength < 8) return false;
  const box = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  return box === "ftyp" || box === "styp";
}
export function isAllowedMime(
  mime: string,
  excludeMimePrefixes?: Set<string>,
): boolean {
  if (!excludeMimePrefixes || excludeMimePrefixes.size === 0) return true;
  const prefix = mime.split(";")[0]?.trim();
  return !prefix || !excludeMimePrefixes.has(prefix);
}
export function pickCandidateFormats<T extends AudioCandidateFormat>({
  adaptiveFormats,
  progressiveFormats,
  quality,
  excludeMimePrefixes,
}: {
  adaptiveFormats: T[];
  progressiveFormats: T[];
  quality: StreamQualityPreference;
  excludeMimePrefixes?: Set<string>;
}): T[] {
  const playableAdaptive = adaptiveFormats.filter(
    (f) =>
      f.has_audio &&
      !f.has_video &&
      Boolean(f.url) &&
      isAllowedMime(f.mime_type, excludeMimePrefixes),
  );
  const splitAdaptiveByCodec = (formats: T[]) => [
    ...orderByQuality(
      formats.filter((f) => f.mime_type.includes("audio/mp4")),
      quality,
    ),
    ...orderByQuality(
      formats.filter((f) => !f.mime_type.includes("audio/mp4")),
      quality,
    ),
  ];
  const adaptiveOrdered = [
    ...splitAdaptiveByCodec(
      playableAdaptive.filter((f) => f.isOriginalTrack !== false),
    ),
    ...splitAdaptiveByCodec(
      playableAdaptive.filter((f) => f.isOriginalTrack === false),
    ),
  ];
  const playableProgressive = orderByQuality(
    progressiveFormats.filter(
      (f) =>
        f.has_audio &&
        Boolean(f.url) &&
        isAllowedMime(f.mime_type, excludeMimePrefixes),
    ),
    quality,
  );
  return [...adaptiveOrdered, ...playableProgressive];
}
