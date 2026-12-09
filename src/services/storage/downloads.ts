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
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;
const MAX_STREAM_CACHE_FILES = 15;
const STREAM_CACHE_META = new Map<string, { uri: string; mimeType: string }>();
const INFLIGHT_STREAM_BUFFERS = new Map<string, Promise<ResolvedStream>>();
function ensureSubdir(base: Directory, name: string): Directory {
  const dir = new Directory(base, name);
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
function buildAudioFile(dir: Directory, videoId: string, mimeType: string): File {
  const ext = getExtensionFromMime(mimeType);
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return new File(dir, `${safeId}.${ext}`);
}
function safeDeleteFile(file: File): void {
  if (!file.exists) return;
  try {
    file.delete();
  } catch {
  }
}
async function writeChunkedStreamToFile(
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
          ...stream.headers,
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
      if (onProgress) {
        const ratio =
          totalBytes > 0
            ? Math.min(0.99, Math.max(0.05, offset / totalBytes))
            : Math.min(0.95, 0.08 + offset / (8 * 1024 * 1024));
        if (ratio - lastReported >= 0.04) {
          lastReported = ratio;
          onProgress(ratio);
        }
      }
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
    }
  }
  return targetFile.exists ? (targetFile.size ?? offset) : offset;
}
async function resolveAndWriteWithRetry(
  videoId: string,
  quality: StreamQualityPreference,
  dir: Directory,
  excludeClients?: string[],
  onProgress?: (progress: number) => void,
  onTargetChosen?: (targetFile: File, resolved: ResolvedStream) => Promise<void>
): Promise<{ targetFile: File; resolved: ResolvedStream; sizeBytes: number }> {
  let resolved = await resolveAudioStream(videoId, quality, {
    skipOffline: true,
    allowChunked: true,
    excludeClients,
  });
  let targetFile = buildAudioFile(dir, videoId, resolved.mimeType);
  if (onTargetChosen) {
    await onTargetChosen(targetFile, resolved);
  }
  try {
    const sizeBytes = await writeChunkedStreamToFile(resolved, targetFile, onProgress);
    return { targetFile, resolved, sizeBytes };
  } catch (firstErr) {
    safeDeleteFile(targetFile);
    const httpStatus = (firstErr as Error & { httpStatus?: number })?.httpStatus;
    if (httpStatus !== 403 && httpStatus !== 410) {
      throw firstErr;
    }
    clearCachedStream(videoId);
    resolved = await resolveAudioStream(videoId, quality, {
      forceRefresh: true,
      skipOffline: true,
      allowChunked: true,
      excludeClients,
    });
    const refreshedTarget = buildAudioFile(dir, videoId, resolved.mimeType);
    if (refreshedTarget.uri !== targetFile.uri) {
      safeDeleteFile(refreshedTarget);
      targetFile = refreshedTarget;
    }
    const sizeBytes = await writeChunkedStreamToFile(resolved, targetFile, onProgress);
    return { targetFile, resolved, sizeBytes };
  }
}
function pruneStreamCacheDir(dir: Directory): void {
  try {
    const files = dir.list().filter((entry): entry is File => entry instanceof File);
    if (files.length <= MAX_STREAM_CACHE_FILES) return;
    const sorted = files
      .map((file) => {
        let modified = 0;
        try {
          modified = file.info().modificationTime ?? 0;
        } catch {
        }
        return { file, modified };
      })
      .sort((a, b) => a.modified - b.modified);
    const removeCount = sorted.length - MAX_STREAM_CACHE_FILES;
    for (let i = 0; i < removeCount; i++) {
      safeDeleteFile(sorted[i].file);
    }
  } catch {
  }
}
export async function bufferStreamToCache(
  videoId: string,
  quality: StreamQualityPreference = 'high',
  excludeClients?: string[]
): Promise<ResolvedStream> {
  const existing = STREAM_CACHE_META.get(videoId);
  if (existing) {
    const existingFile = new File(existing.uri);
    if (existingFile.exists && (existingFile.size ?? 0) > 1024) {
      return {
        videoId,
        url: existing.uri,
        mimeType: existing.mimeType,
        bitrate: 128_000,
        clientUsed: 'CACHE',
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: false,
      };
    }
    STREAM_CACHE_META.delete(videoId);
  }
  const inflight = INFLIGHT_STREAM_BUFFERS.get(videoId);
  if (inflight) {
    return inflight;
  }
  const task = (async (): Promise<ResolvedStream> => {
    const dir = ensureSubdir(Paths.cache, 'stream-cache');
    const { targetFile, resolved, sizeBytes } = await resolveAndWriteWithRetry(
      videoId,
      quality,
      dir,
      excludeClients
    );
    if (sizeBytes <= 0) {
      safeDeleteFile(targetFile);
      throw new Error('Buffered stream file is empty');
    }
    STREAM_CACHE_META.set(videoId, { uri: targetFile.uri, mimeType: resolved.mimeType });
    pruneStreamCacheDir(dir);
    return {
      videoId,
      url: targetFile.uri,
      mimeType: resolved.mimeType,
      bitrate: resolved.bitrate,
      clientUsed: `${resolved.clientUsed}-CACHE`,
      expiresAt: Number.MAX_SAFE_INTEGER,
      isOffline: false,
      contentLength: sizeBytes,
    };
  })().finally(() => {
    INFLIGHT_STREAM_BUFFERS.delete(videoId);
  });
  INFLIGHT_STREAM_BUFFERS.set(videoId, task);
  return task;
}
export async function downloadTrackOffline(
  track: Track,
  quality: StreamQualityPreference = 'high',
  onProgress?: (progress: number) => void
): Promise<string> {
  await upsertTrack(track);
  const dir = ensureSubdir(Paths.document, 'downloads');
  let activeFile: File | null = null;
  try {
    const { targetFile, resolved, sizeBytes } = await resolveAndWriteWithRetry(
      track.videoId,
      quality,
      dir,
      undefined,
      onProgress,
      async (file, res) => {
        activeFile = file;
        await saveDownloadRecord({
          videoId: track.videoId,
          localUri: file.uri,
          mimeType: res.mimeType,
          sizeBytes: 0,
          status: 'downloading',
          progress: 0.05,
          downloadedAt: Date.now(),
        });
        onProgress?.(0.05);
      }
    );
    activeFile = targetFile;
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
    if (activeFile) {
      safeDeleteFile(activeFile);
    }
    await deleteDownloadRecord(track.videoId);
    throw err;
  }
}
export async function removeOfflineDownload(videoId: string, localUri?: string): Promise<void> {
  if (localUri) {
    try {
      safeDeleteFile(new File(localUri));
    } catch {
    }
  }
  await deleteDownloadRecord(videoId);
}
