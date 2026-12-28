import {
  extractAudioStreams,
  resetExtractor,
  type NativeExtractedStream,
} from "@modules/newpipe-extractor";
import { warnDev } from "@/lib/dev-warn";
import {
  getErrorCode,
  isDeviceOffline,
  isNetworkError,
  OfflineNetworkError,
} from "@/lib/network";
import { getCachedStream } from "@/services/storage/audio-cache";
import { getLocalDownloadUri } from "@/services/storage/database";
import type { ResolvedStream, StreamQualityPreference } from "@/types/music";
import {
  extractUrlExpiryMs,
  isAllowedMime,
  pickCandidateFormats,
  type AudioCandidateFormat,
} from "./stream-utils";
type StreamResolveOptions = {
  forceRefresh?: boolean;
  skipOffline?: boolean;
  skipCache?: boolean;
  excludeClients?: string[];
  excludeMimePrefixes?: string[];
  excludeHls?: boolean;
};
type NativeCandidateFormat = AudioCandidateFormat & {
  url: string;
  itag: number;
  deliveryMethod: "PROGRESSIVE_HTTP" | "HLS";
  clientTag: string;
  expiresAt: number;
};
type CachedCandidateList = {
  videoId: string;
  candidates: NativeCandidateFormat[];
};
const STREAM_CACHE = new Map<string, CachedCandidateList>();
const INFLIGHT_RESOLUTIONS = new Map<string, Promise<CachedCandidateList>>();
const streamKeyEpochs = new Map<string, number>();
const EXPIRY_SAFETY_BUFFER_MS = 5 * 60 * 1000;
const HLS_MIME_TYPE = "application/x-mpegURL";
const MAX_STREAM_CACHE_ENTRIES = 30;
const AUTO_RESET_COOLDOWN_MS = 60_000;
const RATE_LIMIT_COOLDOWN_MS = 20_000;
let streamCacheEpoch = 0;
let lastAutoResetAt = 0;
let rateLimitUntilMs = 0;
let onSessionReset: (() => void) | null = null;
export function setOnStreamingSessionReset(listener: () => void): void {
  onSessionReset = listener;
}
export async function resetStreamingSession(): Promise<boolean> {
  const now = Date.now();
  if (now - lastAutoResetAt < AUTO_RESET_COOLDOWN_MS) return false;
  lastAutoResetAt = now;
  clearResolvedStreamCache();
  onSessionReset?.();
  try {
    await resetExtractor();
    return true;
  } catch (err) {
    warnDev("resetExtractor", err);
    return false;
  }
}
function toClientTag(item: NativeExtractedStream): string {
  if (item.deliveryMethod === "HLS") return "NEWPIPE-HLS";
  const trackSuffix = item.isOriginalTrack ? "" : "-alt";
  return item.itag > 0
    ? `NEWPIPE-${item.itag}${trackSuffix}`
    : `NEWPIPE${trackSuffix}`;
}
function selectCandidate(
  entry: CachedCandidateList,
  excluded: Set<string>,
  excludedMimes: Set<string>,
): ResolvedStream | null {
  const now = Date.now();
  const match = entry.candidates.find(
    (c) =>
      !excluded.has(c.clientTag) &&
      isAllowedMime(c.mime_type, excludedMimes) &&
      c.expiresAt - EXPIRY_SAFETY_BUFFER_MS > now,
  );
  if (!match) return null;
  return {
    videoId: entry.videoId,
    url: match.url,
    mimeType: match.mime_type,
    clientUsed: match.clientTag,
    expiresAt: match.expiresAt,
    isOffline: false,
    contentLength: match.content_length,
  };
}
function bumpKeyEpoch(cacheKey: string): number {
  const next = (streamKeyEpochs.get(cacheKey) ?? 0) + 1;
  streamKeyEpochs.set(cacheKey, next);
  return next;
}
export function clearCachedStream(videoId: string): void {
  const keys = new Set([
    ...STREAM_CACHE.keys(),
    ...INFLIGHT_RESOLUTIONS.keys(),
  ]);
  for (const key of keys) {
    if (key.startsWith(`${videoId}:`)) {
      bumpKeyEpoch(key);
      STREAM_CACHE.delete(key);
    }
  }
}
export function clearResolvedStreamCache(): void {
  streamCacheEpoch++;
  STREAM_CACHE.clear();
  streamKeyEpochs.clear();
}
export async function resolveAudioStream(
  videoId: string,
  quality: StreamQualityPreference = "high",
  options?: StreamResolveOptions,
): Promise<ResolvedStream> {
  if (!options?.skipOffline) {
    const localUri = await getLocalDownloadUri(videoId);
    if (localUri) {
      return {
        videoId,
        url: localUri,
        mimeType: "audio/mp4",
        clientUsed: "OFFLINE",
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: true,
      };
    }
    if (!options?.skipCache) {
      const cached = await getCachedStream(videoId);
      if (cached) return cached;
    }
  }
  if (await isDeviceOffline()) {
    throw new OfflineNetworkError();
  }
  const excluded = new Set(options?.excludeClients ?? []);
  const excludedMimes = new Set(options?.excludeMimePrefixes ?? []);
  if (options?.excludeHls) excludedMimes.add(HLS_MIME_TYPE);
  const cacheKey = `${videoId}:${quality}`;
  if (!options?.forceRefresh) {
    const cached = STREAM_CACHE.get(cacheKey);
    if (cached) {
      const picked = selectCandidate(cached, excluded, excludedMimes);
      if (picked) {
        STREAM_CACHE.delete(cacheKey);
        STREAM_CACHE.set(cacheKey, cached);
        return picked;
      }
    }
  }
  let promise = options?.forceRefresh
    ? undefined
    : INFLIGHT_RESOLUTIONS.get(cacheKey);
  if (!promise) {
    const resolveKeyEpoch = options?.forceRefresh
      ? bumpKeyEpoch(cacheKey)
      : (streamKeyEpochs.get(cacheKey) ?? 0);
    promise = extractCandidatesWithReset(
      videoId,
      quality,
      cacheKey,
      resolveKeyEpoch,
    )
      .then(({ entry, epoch, keyEpoch }) => {
        if (
          epoch === streamCacheEpoch &&
          keyEpoch === (streamKeyEpochs.get(cacheKey) ?? 0)
        ) {
          STREAM_CACHE.set(cacheKey, entry);
          if (STREAM_CACHE.size > MAX_STREAM_CACHE_ENTRIES) {
            const oldestKey = STREAM_CACHE.keys().next().value;
            if (oldestKey) STREAM_CACHE.delete(oldestKey);
          }
        }
        return entry;
      })
      .finally(() => {
        if (INFLIGHT_RESOLUTIONS.get(cacheKey) === promise)
          INFLIGHT_RESOLUTIONS.delete(cacheKey);
      });
    INFLIGHT_RESOLUTIONS.set(cacheKey, promise);
  }
  const entry = await promise;
  const picked = selectCandidate(entry, excluded, excludedMimes);
  if (picked) return picked;
  throw new Error(
    `Unable to resolve audio stream for ${videoId} (no playable NewPipe formats)`,
  );
}
async function extractCandidatesWithReset(
  videoId: string,
  quality: StreamQualityPreference,
  cacheKey: string,
  initialKeyEpoch: number,
): Promise<{ entry: CachedCandidateList; epoch: number; keyEpoch: number }> {
  const initialEpoch = streamCacheEpoch;
  try {
    return {
      entry: await extractCandidates(videoId, quality),
      epoch: initialEpoch,
      keyEpoch: initialKeyEpoch,
    };
  } catch (err) {
    const code = getErrorCode(err);
    if (
      err instanceof OfflineNetworkError ||
      code === "ERR_RECAPTCHA_429" ||
      code === "ERR_CONTENT_UNAVAILABLE"
    )
      throw err;
    if (!(await resetStreamingSession())) throw err;
    const retryEpoch = streamCacheEpoch;
    const retryKeyEpoch = streamKeyEpochs.get(cacheKey) ?? 0;
    return {
      entry: await extractCandidates(videoId, quality),
      epoch: retryEpoch,
      keyEpoch: retryKeyEpoch,
    };
  }
}
async function extractCandidates(
  videoId: string,
  quality: StreamQualityPreference,
): Promise<CachedCandidateList> {
  if (Date.now() < rateLimitUntilMs) {
    const err = new Error("ERR_RECAPTCHA_429") as Error & { code?: string };
    err.code = "ERR_RECAPTCHA_429";
    throw err;
  }
  let rawStreams: NativeExtractedStream[];
  try {
    rawStreams = await extractAudioStreams(videoId);
  } catch (err) {
    if (isNetworkError(err) || (await isDeviceOffline()))
      throw new OfflineNetworkError();
    if (getErrorCode(err) === "ERR_RECAPTCHA_429")
      rateLimitUntilMs = Date.now() + RATE_LIMIT_COOLDOWN_MS;
    throw err;
  }
  const allCandidates: NativeCandidateFormat[] = rawStreams.map((item) => ({
    has_audio: true,
    has_video: !item.isAudioOnly,
    mime_type: item.mimeType || (item.isAudioOnly ? "audio/mp4" : "video/mp4"),
    bitrate: item.bitrate || 128_000,
    content_length: item.contentLength ?? undefined,
    itag: item.itag,
    url: item.url,
    isOriginalTrack: item.isOriginalTrack,
    deliveryMethod: item.deliveryMethod,
    clientTag: toClientTag(item),
    expiresAt: extractUrlExpiryMs(item.url),
  }));
  const adaptiveAudio = allCandidates.filter(
    (c) => c.deliveryMethod === "PROGRESSIVE_HTTP" && !c.has_video,
  );
  const progressiveVideo = allCandidates.filter(
    (c) => c.deliveryMethod === "PROGRESSIVE_HTTP" && c.has_video,
  );
  const hlsStreams = allCandidates.filter((c) => c.deliveryMethod === "HLS");
  const candidates = [
    ...pickCandidateFormats({
      adaptiveFormats: adaptiveAudio,
      progressiveFormats: progressiveVideo,
      quality,
    }),
    ...hlsStreams,
  ];
  if (candidates.length === 0) {
    throw new Error(
      `Unable to resolve audio stream for ${videoId} (no playable NewPipe formats)`,
    );
  }
  return {
    videoId,
    candidates,
  };
}
