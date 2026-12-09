import { fetch as expoFetch } from 'expo/fetch';
import { Directory, File, FileMode, type FileHandle, Paths } from 'expo-file-system';

import { clearCachedStream, resolveAudioStream } from '@/services/ytmusic/streamResolver';
import { computeChunkByteRange, parseContentRangeTotal } from '@/services/ytmusic/streamUtils';
import type { ResolvedStream, StreamQualityPreference, Track } from '@/types/music';

import {
  deleteDownloadRecord,
  saveDownloadRecord,
  upsertTrack,
} from './database';

// 512 KiB chunks fit comfortably within googlevideo HTTP range windows and keep memory flat on Android
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;

function getDownloadsDir(): Directory {
  const dir = new Directory(Paths.document, 'downloads');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getExtensionFromMime(mimeType: string): string {
  if (mimeType.includes('webm') || mimeType.includes('opus')) {
    return 'webm';
  }
  if (mimeType.includes('video/mp4')) {
    return 'mp4';
  }
  return 'm4a';
}

function buildTargetFile(videoId: string, mimeType: string): File {
  const ext = getExtensionFromMime(mimeType);
  const dir = getDownloadsDir();
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return new File(dir, `${safeId}.${ext}`);
}

async function downloadStreamToFile(
  stream: ResolvedStream,
  targetFile: File,
  onProgress?: (progress: number) => void
): Promise<number> {
  targetFile.create({ intermediates: true, overwrite: true });

  let handle: FileHandle | null = null;
  let offset = 0;
  let totalBytes = stream.contentLength ?? 0;
  let lastReported = 0;

  try {
    handle = targetFile.open(FileMode.WriteOnly);

    while (totalBytes === 0 || offset < totalBytes) {
      const { start, end } = computeChunkByteRange(offset, DOWNLOAD_CHUNK_SIZE_BYTES, totalBytes);
      const response = await expoFetch(stream.url, {
        headers: {
          Range: `bytes=${start}-${end}`,
        },
      });

      if (!response.ok) {
        const err = new Error(`Download chunk failed with status: ${response.status}`);
        (err as Error & { httpStatus?: number }).httpStatus = response.status;
        throw err;
      }

      const rangeTotal = parseContentRangeTotal(response.headers.get('content-range'));
      if (rangeTotal > 0) {
        totalBytes = rangeTotal;
      } else if (response.status === 200) {
        const cl = Number(response.headers.get('content-length') ?? 0);
        if (Number.isFinite(cl) && cl > 0) {
          totalBytes = cl;
        }
      }

      const bytes = await response.bytes();
      if (bytes.byteLength === 0) {
        break;
      }

      await handle.writeBytes(bytes);
      offset += bytes.byteLength;

      if (totalBytes > 0) {
        const ratio = Math.min(0.99, Math.max(0.05, offset / totalBytes));
        if (ratio - lastReported >= 0.04) {
          lastReported = ratio;
          onProgress?.(ratio);
        }
      } else {
        const estimated = Math.min(0.95, 0.08 + offset / (8 * 1024 * 1024));
        if (estimated - lastReported >= 0.04) {
          lastReported = estimated;
          onProgress?.(estimated);
        }
      }

      // If server returned HTTP 200 without range framing, the entire entity was received in this response
      if (response.status === 200) {
        break;
      }
      if (totalBytes === 0 && bytes.byteLength < end - start + 1) {
        break;
      }
    }
  } finally {
    try {
      handle?.close();
    } catch {
      // ignore handle close errors
    }
  }

  return targetFile.exists ? (targetFile.size ?? offset) : offset;
}

function safeDeleteFile(file: File): void {
  if (!file.exists) return;
  try {
    file.delete();
  } catch {
    // ignore partial cleanup failure
  }
}

export async function downloadTrackOffline(
  track: Track,
  quality: StreamQualityPreference = 'high',
  onProgress?: (progress: number) => void
): Promise<string> {
  await upsertTrack(track);

  let resolved = await resolveAudioStream(track.videoId, quality, { skipOffline: true });
  let targetFile = buildTargetFile(track.videoId, resolved.mimeType);

  await saveDownloadRecord({
    videoId: track.videoId,
    localUri: targetFile.uri,
    mimeType: resolved.mimeType,
    sizeBytes: 0,
    status: 'downloading',
    progress: 0.05,
    downloadedAt: Date.now(),
  });
  onProgress?.(0.05);

  try {
    let sizeBytes: number;
    try {
      sizeBytes = await downloadStreamToFile(resolved, targetFile, onProgress);
    } catch (firstErr) {
      safeDeleteFile(targetFile);
      const httpStatus = (firstErr as Error & { httpStatus?: number })?.httpStatus;
      if (httpStatus !== 403 && httpStatus !== 410) {
        throw firstErr;
      }

      clearCachedStream(track.videoId);
      resolved = await resolveAudioStream(track.videoId, quality, {
        forceRefresh: true,
        skipOffline: true,
      });
      const refreshedTarget = buildTargetFile(track.videoId, resolved.mimeType);
      if (refreshedTarget.uri !== targetFile.uri) {
        safeDeleteFile(refreshedTarget);
        targetFile = refreshedTarget;
      }
      sizeBytes = await downloadStreamToFile(resolved, targetFile, onProgress);
    }

    if (sizeBytes <= 0) {
      throw new Error('Downloaded audio file is empty');
    }

    await saveDownloadRecord({
      videoId: track.videoId,
      localUri: targetFile.uri,
      mimeType: resolved.mimeType,
      sizeBytes,
      status: 'completed',
      progress: 1,
      downloadedAt: Date.now(),
    });
    onProgress?.(1);
    return targetFile.uri;
  } catch (err) {
    safeDeleteFile(targetFile);
    await deleteDownloadRecord(track.videoId);
    throw err;
  }
}

export async function removeOfflineDownload(videoId: string, localUri?: string): Promise<void> {
  if (localUri) {
    try {
      const file = new File(localUri);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // ignore missing file
    }
  }
  await deleteDownloadRecord(videoId);
}
