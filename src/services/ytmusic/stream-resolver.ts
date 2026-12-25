import {
  extractAudioStreams,
  resetExtractor,
  type NativeExtractedStream,
} from "@modules/newpipe-extractor";
import {
  getErrorCode,
  isDeviceOffline,
  isNetworkError,
  OfflineNetworkError,
} from "@/lib/network";
import { getCachedStream } from "@/services/storage/audio-cache";
import { getLocalDownloadUri } from "@/services/storage/database";
import { clearHomeFeedCache } from "@/services/ytmusic/api";
import { resetInnertubeSession } from "@/services/ytmusic/client";
import type { ResolvedStream, StreamQualityPreference } from "@/types/music";
import {
  extractUrlExpiryMs,
  isAllowedMime,
  pickCandidateFormats,
  type AudioCandidateFormat,
} from "./stream-utils";
export type StreamResolveOptions = {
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
};
const STREAM_CACHE = new Map<string, ResolvedStream>();
const INFLIGHT_RESOLUTIONS = new Map<string, Promise<ResolvedStream>>();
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
  INFLIGHT_RESOLUTIONS.clear();
  onSessionReset?.();
  clearHomeFeedCache();
  resetInnertubeSession();
  try {
    await resetExtractor();
  } catch {}
  return true;
}
function toClientTag(item: NativeExtractedStream): string {
  if (item.deliveryMethod === "HLS") return "NEWPIPE-HLS";
  const trackSuffix = item.isOriginalTrack ? "" : "-alt";
  return item.itag > 0
    ? `NEWPIPE-${item.itag}${trackSuffix}`
    : `NEWPIPE${trackSuffix}`;
}
export function clearCachedStream(videoId: string): void {
  for (const key of STREAM_CACHE.keys())
    if (key.startsWith(`${videoId}:`)) STREAM_CACHE.delete(key);
}
export function clearResolvedStreamCache(): void {
  streamCacheEpoch++;
  STREAM_CACHE.clear();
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
  if (options?.excludeHls) {
    excludedMimes.add(HLS_MIME_TYPE);
  }
  const cacheKey = `${videoId}:${quality}`;
  if (!options?.forceRefresh) {
    const cached = STREAM_CACHE.get(cacheKey);
    const cachedMimePrefix = cached?.mimeType.split(";")[0]?.trim();
    if (
      cached &&
      !excluded.has(cached.clientUsed) &&
      (!cachedMimePrefix || !excludedMimes.has(cachedMimePrefix)) &&
      cached.expiresAt - EXPIRY_SAFETY_BUFFER_MS > Date.now()
    ) {
      STREAM_CACHE.delete(cacheKey);
      STREAM_CACHE.set(cacheKey, cached);
      return cached;
    }
  }
  const inflightKey = `${cacheKey}:${[...excluded].sort().join(",")}:${[...excludedMimes].sort().join(",")}`;
  const inflight = INFLIGHT_RESOLUTIONS.get(inflightKey);
  if (inflight) {
    return inflight;
  }
  const resolveEpoch = streamCacheEpoch;
  const promise = resolveViaNewPipe(videoId, quality, excluded, excludedMimes)
    .then((resolved) => {
      if (
        resolveEpoch === streamCacheEpoch &&
        excluded.size === 0 &&
        excludedMimes.size === 0
      ) {
        STREAM_CACHE.set(cacheKey, resolved);
        if (STREAM_CACHE.size > MAX_STREAM_CACHE_ENTRIES) {
          const oldestKey = STREAM_CACHE.keys().next().value;
          if (oldestKey) STREAM_CACHE.delete(oldestKey);
        }
      }
      return resolved;
    })
    .finally(() => {
      if (INFLIGHT_RESOLUTIONS.get(inflightKey) === promise)
        INFLIGHT_RESOLUTIONS.delete(inflightKey);
    });
  INFLIGHT_RESOLUTIONS.set(inflightKey, promise);
  return promise;
}
async function resolveViaNewPipe(
  videoId: string,
  quality: StreamQualityPreference,
  excluded: Set<string>,
  excludedMimes: Set<string>,
  allowResetRetry = true,
): Promise<ResolvedStream> {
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
    const code = getErrorCode(err);
    if (code === "ERR_RECAPTCHA_429") {
      rateLimitUntilMs = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      void resetStreamingSession();
      throw err;
    }
    if (allowResetRetry && code !== "ERR_CONTENT_UNAVAILABLE") {
      const didReset = await resetStreamingSession();
      if (didReset)
        return resolveViaNewPipe(
          videoId,
          quality,
          excluded,
          excludedMimes,
          false,
        );
    }
    throw err;
  }
  const allCandidates: NativeCandidateFormat[] = rawStreams
    .map((item) => ({
      has_audio: true,
      has_video: !item.isAudioOnly,
      mime_type:
        item.mimeType || (item.isAudioOnly ? "audio/mp4" : "video/mp4"),
      bitrate: item.bitrate || 128_000,
      content_length: item.contentLength ?? undefined,
      itag: item.itag,
      url: item.url,
      isOriginalTrack: item.isOriginalTrack,
      deliveryMethod: item.deliveryMethod,
      clientTag: toClientTag(item),
    }))
    .filter((candidate) => !excluded.has(candidate.clientTag));
  const adaptiveAudio = allCandidates.filter(
    (c) => c.deliveryMethod === "PROGRESSIVE_HTTP" && !c.has_video,
  );
  const progressiveVideo = allCandidates.filter(
    (c) => c.deliveryMethod === "PROGRESSIVE_HTTP" && c.has_video,
  );
  const hlsStreams = allCandidates.filter(
    (c) =>
      c.deliveryMethod === "HLS" && isAllowedMime(c.mime_type, excludedMimes),
  );
  const candidates = [
    ...pickCandidateFormats(
      adaptiveAudio,
      progressiveVideo,
      quality,
      excludedMimes,
    ),
    ...hlsStreams,
  ];
  if (candidates.length === 0) {
    throw new Error(
      `Unable to resolve audio stream for ${videoId} (no playable NewPipe formats)`,
    );
  }
  const top = candidates[0];
  return {
    videoId,
    url: top.url,
    mimeType: top.mime_type,
    clientUsed: top.clientTag,
    expiresAt: extractUrlExpiryMs(top.url),
    isOffline: false,
    contentLength: top.content_length,
  };
}
