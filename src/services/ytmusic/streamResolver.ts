import type { Types } from 'youtubei.js/react-native';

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

/**
 * Prioritized InnerTube client order based on live Android ExoPlayer & download testing:
 * - YTMUSIC & MWEB return both adaptive audio and progressive itag 18 MP4 streams
 * - IOS provides clean un-ciphered adaptive streams when not gated
 * - ANDROID, ANDROID_VR, TV, WEB provide additional automatic fallbacks
 */
const CLIENT_PRIORITY: Types.InnerTubeClient[] = [
  'YTMUSIC',
  'MWEB',
  'IOS',
  'ANDROID',
  'ANDROID_VR',
  'TV',
  'WEB',
];

const STREAM_CACHE = new Map<string, ResolvedStream>();
const INFLIGHT_RESOLUTIONS = new Map<string, Promise<ResolvedStream>>();

// Refresh streams 5 minutes before their googlevideo expire timestamp
const EXPIRY_SAFETY_BUFFER_MS = 5 * 60 * 1000;
// YouTube caps unauthenticated adaptive streams on some tracks after 1 MiB (1,048,576 bytes)
const SABR_CUTOFF_BYTES = 1_048_576;

export function clearCachedStream(videoId: string): void {
  for (const key of STREAM_CACHE.keys()) {
    if (key.startsWith(`${videoId}:`)) {
      STREAM_CACHE.delete(key);
    }
  }
}

async function probeOpenRangeHead(
  url: string,
  startByte: number
): Promise<{ ok: boolean; status: number; totalBytes: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    // Use HEAD with an open-ended Range: ExoPlayer OkHttpDataSource opens streams this way,
    // whereas closed 1 KB Range probes pass on some adaptive URLs that 403 on real playback.
    let response = await fetch(url, {
      method: 'HEAD',
      headers: {
        Range: `bytes=${startByte}-`,
      },
      signal: controller.signal,
    });

    if (response.status === 405) {
      response = await fetch(url, {
        headers: {
          Range: `bytes=${startByte}-${startByte + 1023}`,
        },
        signal: controller.signal,
      });
      try {
        await response.body?.cancel?.();
      } catch {
        // ignore cancel error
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
  knownLength?: number
): Promise<{ accessible: boolean; totalBytes: number; status: number }> {
  const head = await probeOpenRangeHead(url, 0);
  if (!head.ok) {
    return { accessible: false, totalBytes: 0, status: head.status };
  }

  const totalBytes = knownLength && knownLength > 0 ? knownLength : head.totalBytes;

  // Also check past the 1 MiB SABR cutoff so playback and downloads never stall mid-track
  if (totalBytes > SABR_CUTOFF_BYTES + 1024) {
    const pastThreshold = await probeOpenRangeHead(url, SABR_CUTOFF_BYTES);
    if (!pastThreshold.ok) {
      return { accessible: false, totalBytes, status: pastThreshold.status };
    }
  }

  return { accessible: true, totalBytes, status: head.status };
}

export async function resolveAudioStream(
  videoId: string,
  quality: StreamQualityPreference = 'high',
  options?: { forceRefresh?: boolean; skipOffline?: boolean }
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

  const cacheKey = `${videoId}:${quality}`;
  if (!options?.forceRefresh) {
    const cached = STREAM_CACHE.get(cacheKey);
    if (cached && cached.expiresAt - EXPIRY_SAFETY_BUFFER_MS > Date.now()) {
      return cached;
    }
  }

  const inflight = INFLIGHT_RESOLUTIONS.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const promise = resolveViaInnertube(videoId, quality)
    .then((resolved) => {
      STREAM_CACHE.set(cacheKey, resolved);
      return resolved;
    })
    .finally(() => {
      INFLIGHT_RESOLUTIONS.delete(cacheKey);
    });

  INFLIGHT_RESOLUTIONS.set(cacheKey, promise);
  return promise;
}

async function resolveViaInnertube(
  videoId: string,
  quality: StreamQualityPreference
): Promise<ResolvedStream> {
  const yt = await getInnertube();
  const errors: string[] = [];

  for (const client of CLIENT_PRIORITY) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const playability = info.playability_status?.status;
      if (playability && playability !== 'OK') {
        errors.push(`${client}: ${playability}`);
        continue;
      }

      const adaptiveFormats = info.streaming_data?.adaptive_formats ?? [];
      const progressiveFormats = info.streaming_data?.formats ?? [];
      const candidates = pickCandidateFormats(adaptiveFormats, progressiveFormats, quality);
      if (candidates.length === 0) {
        errors.push(`${client}: no playable audio format`);
        continue;
      }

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

          const probe = await probeStreamAccessibility(url, candidate.content_length);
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
