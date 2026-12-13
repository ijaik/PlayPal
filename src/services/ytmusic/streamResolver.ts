import { getCachedStream } from "@/services/storage/audioCache";
import { getLocalDownloadUri } from "@/services/storage/database";
import { settingsStorage } from "@/services/storage/settings";
import { resolveWithInnerTube } from "@/services/streaming/engines/innerTube";
import type { ResolvedStream, StreamQualityPreference } from "@/types/music";
import {
  extractAudioStreams,
  type NativeExtractedStream,
} from "../../../modules/newpipe-extractor/src/NewPipeExtractorModule";
import {
  extractUrlExpiryMs,
  isAllowedMime,
  parseContentRangeTotal,
  pickAudioFormat,
  pickCandidateFormats,
  type AudioCandidateFormat,
} from "./streamUtils";
export { extractUrlExpiryMs, pickAudioFormat };
export type StreamResolveOptions = {
  forceRefresh?: boolean;
  skipOffline?: boolean;
  skipCache?: boolean;
  excludeClients?: string[];
  excludeMimePrefixes?: string[];
  allowChunked?: boolean;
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
const SABR_CUTOFF_BYTES = 1_048_576;
const PROBE_CHUNK_BYTES = 65_536;
const HLS_MIME_TYPE = "application/x-mpegURL";
function toClientTag(item: NativeExtractedStream): string {
  if (item.deliveryMethod === "HLS") return "NEWPIPE-HLS";
  return item.itag > 0 ? `NEWPIPE-${item.itag}` : "NEWPIPE";
}
export function clearCachedStream(videoId: string): void {
  for (const key of STREAM_CACHE.keys()) {
    if (key.startsWith(`${videoId}:`)) {
      STREAM_CACHE.delete(key);
    }
  }
}
async function fetchWithTimeout(
  url: string,
  headers?: Record<string, string>,
): Promise<{
  response: Response;
  controller: AbortController;
  dispose: () => void;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const response = await fetch(url, { headers, signal: controller.signal });
  return {
    response,
    controller,
    dispose: () => clearTimeout(timeout),
  };
}
async function probeByteRange(
  url: string,
  startByte: number,
  endByte: number,
): Promise<{ ok: boolean; status: number; totalBytes: number }> {
  let cleanup = () => {};
  try {
    const { response, controller, dispose } = await fetchWithTimeout(url, {
      Range: `bytes=${startByte}-${endByte}`,
    });
    cleanup = dispose;
    if (response.status === 200) {
      controller.abort();
    } else {
      try {
        await response.arrayBuffer();
      } catch {}
    }
    const totalBytes = parseContentRangeTotal(
      response.headers.get("content-range"),
    );
    return { ok: response.ok, status: response.status, totalBytes };
  } catch {
    return { ok: false, status: 0, totalBytes: 0 };
  } finally {
    cleanup();
  }
}
async function probeHlsPlaylist(
  url: string,
): Promise<{ accessible: boolean; status: number }> {
  let cleanup = () => {};
  try {
    const { response, controller, dispose } = await fetchWithTimeout(url);
    cleanup = dispose;
    const ok = response.ok;
    const status = response.status;
    controller.abort();
    return { accessible: ok, status };
  } catch {
    return { accessible: false, status: 0 };
  } finally {
    cleanup();
  }
}
async function probeStreamAccessibility(
  url: string,
  knownLength: number | undefined,
): Promise<{ accessible: boolean; totalBytes: number; status: number }> {
  const first = await probeByteRange(url, 0, 63);
  if (!first.ok) {
    return { accessible: false, totalBytes: 0, status: first.status };
  }
  const totalBytes =
    knownLength && knownLength > 0 ? knownLength : first.totalBytes;
  if (totalBytes > SABR_CUTOFF_BYTES + 1024) {
    const endByte = Math.min(
      totalBytes - 1,
      SABR_CUTOFF_BYTES + PROBE_CHUNK_BYTES - 1,
    );
    const pastThreshold = await probeByteRange(url, SABR_CUTOFF_BYTES, endByte);
    if (!pastThreshold.ok) {
      return { accessible: false, totalBytes, status: pastThreshold.status };
    }
  } else if (totalBytes > 4096) {
    const midStart = Math.floor(totalBytes / 2);
    const endByte = Math.min(totalBytes - 1, midStart + PROBE_CHUNK_BYTES - 1);
    const midProbe = await probeByteRange(url, midStart, endByte);
    if (!midProbe.ok) {
      return { accessible: false, totalBytes, status: midProbe.status };
    }
  }
  return { accessible: true, totalBytes, status: first.status };
}
export async function resolveAudioStream(
  videoId: string,
  quality: StreamQualityPreference = "high",
  options?: StreamResolveOptions,
): Promise<ResolvedStream> {
  if (!options?.skipOffline) {
    if (!options?.skipCache) {
      const cached = await getCachedStream(videoId);
      if (cached) return cached;
    }
    const localUri = await getLocalDownloadUri(videoId);
    if (localUri) {
      return {
        videoId,
        url: localUri,
        mimeType: "audio/mp4",
        bitrate: 128_000,
        clientUsed: "OFFLINE",
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: true,
      };
    }
  }
  const excluded = new Set(options?.excludeClients ?? []);
  const excludedMimes = new Set(options?.excludeMimePrefixes ?? []);
  if (options?.allowChunked) {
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
      return cached;
    }
  }
  const inflightKey = `${cacheKey}:${[...excluded].sort().join(",")}:${[...excludedMimes].sort().join(",")}`;
  const inflight = INFLIGHT_RESOLUTIONS.get(inflightKey);
  if (inflight) {
    return inflight;
  }
  const promise = resolveWithEngines(videoId, quality, excluded, excludedMimes)
    .then((resolved) => {
      if (excluded.size === 0 && excludedMimes.size === 0) {
        STREAM_CACHE.set(cacheKey, resolved);
      }
      return resolved;
    })
    .finally(() => {
      INFLIGHT_RESOLUTIONS.delete(inflightKey);
    });
  INFLIGHT_RESOLUTIONS.set(inflightKey, promise);
  return promise;
}
async function resolveWithEngines(
  videoId: string,
  quality: StreamQualityPreference,
  excluded: Set<string>,
  excludedMimes: Set<string>,
): Promise<ResolvedStream> {
  if (
    settingsStorage.getPlaybackEngine() === "auto" &&
    !excluded.has("INNERTUBE")
  ) {
    const innerTube = await resolveWithInnerTube(videoId);
    if (innerTube) {
      return {
        videoId,
        url: innerTube.url,
        mimeType: innerTube.mimeType,
        bitrate: innerTube.bitrate,
        clientUsed: "INNERTUBE",
        expiresAt: innerTube.expiresAt,
        isOffline: false,
      };
    }
  }
  return resolveViaNewPipe(videoId, quality, excluded, excludedMimes);
}
async function resolveViaNewPipe(
  videoId: string,
  quality: StreamQualityPreference,
  excluded: Set<string>,
  excludedMimes: Set<string>,
): Promise<ResolvedStream> {
  const rawStreams = await extractAudioStreams(videoId);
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
      false,
      excludedMimes,
    ),
    ...hlsStreams,
  ];
  if (candidates.length === 0) {
    throw new Error(
      `Unable to resolve audio stream for ${videoId} (no playable NewPipe formats)`,
    );
  }
  const errors: string[] = [];
  for (const candidate of candidates) {
    if (candidate.deliveryMethod === "HLS") {
      const probe = await probeHlsPlaylist(candidate.url);
      if (!probe.accessible) {
        errors.push(`${candidate.clientTag}: HTTP ${probe.status}`);
        continue;
      }
      return {
        videoId,
        url: candidate.url,
        mimeType: candidate.mime_type,
        bitrate: candidate.bitrate,
        clientUsed: candidate.clientTag,
        expiresAt: extractUrlExpiryMs(candidate.url),
        isOffline: false,
      };
    }
    const probe = await probeStreamAccessibility(
      candidate.url,
      candidate.content_length,
    );
    if (!probe.accessible) {
      errors.push(`${candidate.clientTag}: HTTP ${probe.status}`);
      continue;
    }
    return {
      videoId,
      url: candidate.url,
      mimeType: candidate.mime_type,
      bitrate: candidate.bitrate,
      clientUsed: candidate.clientTag,
      expiresAt: extractUrlExpiryMs(candidate.url),
      isOffline: false,
      contentLength:
        probe.totalBytes > 0 ? probe.totalBytes : candidate.content_length,
    };
  }
  throw new Error(
    `Unable to resolve audio stream for ${videoId} (${errors.join(" | ")})`,
  );
}
