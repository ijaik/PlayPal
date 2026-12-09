import { Constants, type Types } from 'youtubei.js/react-native';
import { getLocalDownloadUri } from '@/services/storage/database';
import type { ResolvedStream, StreamQualityPreference } from '@/types/music';
import { getInnertube } from './client';
import {
  extractUrlExpiryMs,
  parseContentRangeTotal,
  pickAudioFormat,
  pickCandidateFormats,
} from './streamUtils';
export { extractUrlExpiryMs, pickAudioFormat };
export type StreamResolveOptions = {
  forceRefresh?: boolean;
  skipOffline?: boolean;
  excludeClients?: string[];
  allowChunked?: boolean;
};
const DIRECT_CLIENT_PRIORITY: Types.InnerTubeClient[] = [
  'YTMUSIC',
  'ANDROID',
  'MWEB',
  'WEB',
  'IOS',
  'ANDROID_VR',
  'TV',
];
const CHUNKED_CLIENT_PRIORITY: Types.InnerTubeClient[] = [
  'IOS',
  'YTMUSIC',
  'MWEB',
  'ANDROID',
  'ANDROID_VR',
  'TV',
  'WEB',
];
const WEB_CLIENTS = new Set<Types.InnerTubeClient>(['YTMUSIC', 'MWEB', 'WEB']);
const STREAM_CACHE = new Map<string, ResolvedStream>();
const INFLIGHT_RESOLUTIONS = new Map<string, Promise<ResolvedStream>>();
const EXPIRY_SAFETY_BUFFER_MS = 5 * 60 * 1000;
const SABR_CUTOFF_BYTES = 1_048_576;
function getClientStreamHeaders(client: Types.InnerTubeClient): Record<string, string> | undefined {
  return WEB_CLIENTS.has(client) ? { ...Constants.STREAM_HEADERS } : undefined;
}
export function clearCachedStream(videoId: string): void {
  for (const key of STREAM_CACHE.keys()) {
    if (key.startsWith(`${videoId}:`)) {
      STREAM_CACHE.delete(key);
    }
  }
}
async function probeByteRange(
  url: string,
  startByte: number,
  endByte: number | null,
  headers?: Record<string, string>
): Promise<{ ok: boolean; status: number; totalBytes: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const rangeValue = endByte === null ? `bytes=${startByte}-` : `bytes=${startByte}-${endByte}`;
  try {
    let response =
      endByte === null
        ? await fetch(url, {
            method: 'HEAD',
            headers: { ...headers, Range: rangeValue },
            signal: controller.signal,
          })
        : null;
    if (!response || response.status === 405 || response.status === 403) {
      response = await fetch(url, {
        headers: { ...headers, Range: rangeValue },
        signal: controller.signal,
      });
      if (endByte === null) {
        controller.abort();
      } else {
        try {
          await response.arrayBuffer();
        } catch {
        }
      }
    }
    const totalBytes = parseContentRangeTotal(response.headers.get('content-range'));
    return { ok: response.ok, status: response.status, totalBytes };
  } catch {
    return { ok: false, status: 0, totalBytes: 0 };
  } finally {
    clearTimeout(timeout);
  }
}
async function probeStreamAccessibility(
  url: string,
  knownLength: number | undefined,
  allowChunked: boolean,
  headers?: Record<string, string>
): Promise<{ accessible: boolean; totalBytes: number; status: number }> {
  const firstEnd = allowChunked ? 63 : null;
  const first = await probeByteRange(url, 0, firstEnd, headers);
  if (!first.ok) {
    return { accessible: false, totalBytes: 0, status: first.status };
  }
  const totalBytes = knownLength && knownLength > 0 ? knownLength : first.totalBytes;
  if (totalBytes > SABR_CUTOFF_BYTES + 1024) {
    const pastEnd = allowChunked ? SABR_CUTOFF_BYTES + 63 : null;
    const pastThreshold = await probeByteRange(url, SABR_CUTOFF_BYTES, pastEnd, headers);
    if (!pastThreshold.ok) {
      return { accessible: false, totalBytes, status: pastThreshold.status };
    }
  }
  return { accessible: true, totalBytes, status: first.status };
}
export async function resolveAudioStream(
  videoId: string,
  quality: StreamQualityPreference = 'high',
  options?: StreamResolveOptions
): Promise<ResolvedStream> {
  if (!options?.skipOffline) {
    const localUri = await getLocalDownloadUri(videoId);
    if (localUri) {
      return {
        videoId,
        url: localUri,
        mimeType: 'audio/mp4',
        bitrate: 128_000,
        clientUsed: 'OFFLINE',
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: true,
      };
    }
  }
  const allowChunked = Boolean(options?.allowChunked);
  const excluded = new Set(options?.excludeClients ?? []);
  const cacheKey = `${videoId}:${quality}:${allowChunked ? 'chunked' : 'direct'}`;
  if (!options?.forceRefresh) {
    const cached = STREAM_CACHE.get(cacheKey);
    if (
      cached &&
      !excluded.has(cached.clientUsed) &&
      cached.expiresAt - EXPIRY_SAFETY_BUFFER_MS > Date.now()
    ) {
      return cached;
    }
  }
  const inflightKey = `${cacheKey}:${[...excluded].sort().join(',')}`;
  const inflight = INFLIGHT_RESOLUTIONS.get(inflightKey);
  if (inflight) {
    return inflight;
  }
  const promise = resolveViaInnertube(videoId, quality, allowChunked, excluded)
    .then((resolved) => {
      if (excluded.size === 0) {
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
async function resolveViaInnertube(
  videoId: string,
  quality: StreamQualityPreference,
  allowChunked: boolean,
  excluded: Set<string>
): Promise<ResolvedStream> {
  const yt = await getInnertube();
  const errors: string[] = [];
  const clients = (allowChunked ? CHUNKED_CLIENT_PRIORITY : DIRECT_CLIENT_PRIORITY).filter(
    (c) => !excluded.has(c)
  );
  for (const client of clients) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const playability = info.playability_status?.status;
      if (playability && playability !== 'OK') {
        errors.push(`${client}: ${playability}`);
        continue;
      }
      const adaptiveFormats = info.streaming_data?.adaptive_formats ?? [];
      const progressiveFormats = info.streaming_data?.formats ?? [];
      const candidates = pickCandidateFormats(
        adaptiveFormats,
        progressiveFormats,
        quality,
        !allowChunked
      );
      if (candidates.length === 0) {
        errors.push(`${client}: no playable audio format`);
        continue;
      }
      const headers = getClientStreamHeaders(client);
      const blockedAdaptiveMimePrefixes = new Set<string>();
      for (const candidate of candidates) {
        const mimePrefix = candidate.mime_type.split(';')[0]?.trim() || 'audio';
        const isAdaptive = !candidate.has_video;
        if (isAdaptive && blockedAdaptiveMimePrefixes.has(mimePrefix)) {
          continue;
        }
        try {
          const url = await candidate.decipher(yt.session.player);
          if (!url) {
            errors.push(`${client} itag ${candidate.itag ?? '?'}: empty deciphered url`);
            continue;
          }
          const probe = await probeStreamAccessibility(
            url,
            candidate.content_length,
            allowChunked,
            headers
          );
          if (!probe.accessible) {
            errors.push(`${client} itag ${candidate.itag ?? '?'}: HTTP ${probe.status}`);
            if (isAdaptive && probe.status === 403) {
              blockedAdaptiveMimePrefixes.add(mimePrefix);
            }
            continue;
          }
          return {
            videoId,
            url,
            mimeType: candidate.mime_type || 'audio/mp4',
            bitrate: candidate.bitrate || 128_000,
            clientUsed: client,
            expiresAt: extractUrlExpiryMs(url),
            isOffline: false,
            contentLength: probe.totalBytes > 0 ? probe.totalBytes : candidate.content_length,
            headers,
          };
        } catch (candidateErr) {
          const msg = candidateErr instanceof Error ? candidateErr.message : String(candidateErr);
          errors.push(`${client} itag ${candidate.itag ?? '?'}: ${msg}`);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${client}: ${message}`);
    }
  }
  throw new Error(`Unable to resolve audio stream for ${videoId} (${errors.join(' | ')})`);
}
