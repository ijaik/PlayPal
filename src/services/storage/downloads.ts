import { fetch as expoFetch } from "expo/fetch";
import {
  Directory,
  File,
  FileMode,
  type FileHandle,
  Paths,
} from "expo-file-system";
import { queryClient } from "@/lib/query-client";
import {
  cacheDir,
  cacheRelPath,
  clearAudioCache,
  getCachedEntry,
  saveCachedFile,
  touchCachedTrack,
} from "@/services/storage/audio-cache";
import {
  buildAudioFile,
  ensureSubdir,
  pruneDirectoryByMaxFiles,
  safeDeleteFile,
  sanitizeId,
} from "@/services/storage/file-utils";
import { settingsStorage } from "@/services/storage/settings";
import {
  clearCachedStream,
  resolveAudioStream,
} from "@/services/ytmusic/stream-resolver";
import {
  computeChunkByteRange,
  hasValidMediaHeader,
  parseContentRangeTotal,
} from "@/services/ytmusic/stream-utils";
import type {
  ResolvedStream,
  StreamQualityPreference,
  Track,
} from "@/types/music";
import {
  deleteDownloadRecord,
  getLocalDownloadUri,
  saveDownloadRecord,
  upsertTrack,
} from "./database";
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;
const MAX_STREAM_CACHE_FILES = 15;
const STREAM_CACHE_META = new Map<
  string,
  { uri: string; mimeType: string; clientUsed: string }
>();
const INFLIGHT_STREAM_BUFFERS = new Map<string, Promise<ResolvedStream>>();
export function evictCachedStream(videoId: string): void {
  STREAM_CACHE_META.delete(videoId);
  try {
    const dir = ensureSubdir(Paths.cache, "stream-cache");
    for (const mime of ["audio/mp4", "video/mp4", "audio/webm"]) {
      safeDeleteFile(buildAudioFile(dir, videoId, mime));
    }
  } catch {}
}
export async function writeChunkedStreamToFile(
  stream: ResolvedStream,
  targetFile: File,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<number> {
  targetFile.create({ intermediates: true, overwrite: true });
  let handle: FileHandle | null = null;
  let offset = 0;
  let totalBytes = stream.contentLength ?? 0;
  let lastReported = 0;
  try {
    handle = targetFile.open(FileMode.WriteOnly);
    while (totalBytes === 0 || offset < totalBytes) {
      const { start, end } = computeChunkByteRange(
        offset,
        DOWNLOAD_CHUNK_SIZE_BYTES,
        totalBytes,
      );
      const response = await expoFetch(stream.url, {
        credentials: "omit",
        signal,
        headers: {
          Range: `bytes=${start}-${end}`,
        },
      });
      if (!response.ok) {
        const err = new Error(
          `Download chunk failed with status: ${response.status}`,
        );
        (err as Error & { httpStatus?: number }).httpStatus = response.status;
        throw err;
      }
      const rangeTotal = parseContentRangeTotal(
        response.headers.get("content-range"),
      );
      if (rangeTotal > 0) {
        totalBytes = rangeTotal;
      } else if (response.status === 200) {
        const cl = Number(response.headers.get("content-length") ?? 0);
        if (Number.isFinite(cl) && cl > 0) {
          totalBytes = cl;
        }
      }
      const bytes = await response.bytes();
      if (bytes.byteLength === 0) {
        break;
      }
      if (offset === 0 && !hasValidMediaHeader(bytes, stream.mimeType)) {
        throw new Error("Invalid audio container header");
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
    if (totalBytes > 0 && offset < totalBytes) {
      throw new Error(
        `Downloaded stream incomplete (${offset}/${totalBytes} bytes)`,
      );
    }
  } finally {
    try {
      handle?.close();
    } catch {}
  }
  return targetFile.exists ? (targetFile.size ?? offset) : offset;
}
async function resolveAndWriteWithRetry(
  videoId: string,
  quality: StreamQualityPreference,
  dir: Directory,
  excludeClients?: string[],
  onProgress?: (progress: number) => void,
  onTargetChosen?: (
    targetFile: File,
    resolved: ResolvedStream,
  ) => Promise<void>,
  excludeMimePrefixes?: string[],
): Promise<{ targetFile: File; resolved: ResolvedStream; sizeBytes: number }> {
  const failedClients = new Set<string>(excludeClients ?? []);
  const maxAttempts = 6;
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const resolved = await resolveAudioStream(videoId, quality, {
      forceRefresh: attempt > 0,
      skipOffline: true,
      allowChunked: true,
      excludeClients: [...failedClients],
      excludeMimePrefixes,
    });
    const targetFile = buildAudioFile(dir, videoId, resolved.mimeType);
    if (onTargetChosen && attempt === 0) {
      await onTargetChosen(targetFile, resolved);
    }
    try {
      const sizeBytes = await writeChunkedStreamToFile(
        resolved,
        targetFile,
        onProgress,
      );
      return { targetFile, resolved, sizeBytes };
    } catch (err) {
      lastErr = err;
      safeDeleteFile(targetFile);
      const httpStatus = (err as Error & { httpStatus?: number })?.httpStatus;
      if (httpStatus === 401) {
        throw err;
      }
      failedClients.add(resolved.clientUsed);
      clearCachedStream(videoId);
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Download failed after client retries");
}
export async function bufferStreamToCache(
  videoId: string,
  quality: StreamQualityPreference = "high",
  excludeClients?: string[],
  excludeMimePrefixes?: string[],
): Promise<ResolvedStream> {
  const existing = STREAM_CACHE_META.get(videoId);
  const existingMimePrefix = existing?.mimeType.split(";")[0]?.trim();
  const isExcludedClient = Boolean(
    existing && excludeClients?.includes(existing.clientUsed),
  );
  const isExcludedMime =
    Boolean(existingMimePrefix) &&
    Boolean(excludeMimePrefixes?.includes(existingMimePrefix!));
  if (existing && !isExcludedClient && !isExcludedMime) {
    const existingFile = new File(existing.uri);
    if (existingFile.exists && (existingFile.size ?? 0) > 1024) {
      return {
        videoId,
        url: existing.uri,
        mimeType: existing.mimeType,
        bitrate: 128_000,
        clientUsed: "CACHE",
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: false,
      };
    }
    STREAM_CACHE_META.delete(videoId);
  }
  const inflightKey = `${videoId}:${quality}:${(excludeClients ?? []).slice().sort().join(",")}:${(excludeMimePrefixes ?? []).slice().sort().join(",")}`;
  const inflight = INFLIGHT_STREAM_BUFFERS.get(inflightKey);
  if (inflight) {
    return inflight;
  }
  const task = (async (): Promise<ResolvedStream> => {
    const dir = ensureSubdir(Paths.cache, "stream-cache");
    const { targetFile, resolved, sizeBytes } = await resolveAndWriteWithRetry(
      videoId,
      quality,
      dir,
      excludeClients,
      undefined,
      undefined,
      excludeMimePrefixes,
    );
    if (sizeBytes <= 0) {
      safeDeleteFile(targetFile);
      throw new Error("Buffered stream file is empty");
    }
    STREAM_CACHE_META.set(videoId, {
      uri: targetFile.uri,
      mimeType: resolved.mimeType,
      clientUsed: resolved.clientUsed,
    });
    pruneDirectoryByMaxFiles(dir, MAX_STREAM_CACHE_FILES);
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
    INFLIGHT_STREAM_BUFFERS.delete(inflightKey);
  });
  INFLIGHT_STREAM_BUFFERS.set(inflightKey, task);
  return task;
}
export async function downloadTrackOffline(
  track: Track,
  quality: StreamQualityPreference = "high",
  onProgress?: (progress: number) => void,
): Promise<string> {
  const existingUri = await getLocalDownloadUri(track.videoId);
  if (existingUri) return existingUri;
  const cached = await getCachedEntry(track.videoId);
  if (cached) {
    await upsertTrack(track);
    const dir = ensureSubdir(Paths.document, "downloads");
    const targetFile = buildAudioFile(dir, track.videoId, cached.mimeType);
    try {
      if (targetFile.exists) targetFile.delete();
      const source = new File(Paths.document, cached.relPath);
      await source.copy(targetFile);
      const sizeBytes = targetFile.size ?? cached.sizeBytes;
      await saveDownloadRecord({
        videoId: track.videoId,
        localUri: targetFile.uri,
        mimeType: cached.mimeType,
        sizeBytes,
        status: "completed",
        progress: 1,
        downloadedAt: Date.now(),
      });
      onProgress?.(1);
      return targetFile.uri;
    } catch {
      safeDeleteFile(targetFile);
    }
  }
  await upsertTrack(track);
  const dir = ensureSubdir(Paths.document, "downloads");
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
          status: "downloading",
          progress: 0.05,
          downloadedAt: Date.now(),
        });
        onProgress?.(0.05);
      },
    );
    activeFile = targetFile;
    if (sizeBytes <= 0) {
      throw new Error("Downloaded audio file is empty");
    }
    await saveDownloadRecord({
      videoId: track.videoId,
      localUri: targetFile.uri,
      mimeType: resolved.mimeType,
      sizeBytes,
      status: "completed",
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
const cacheJobs = new Map<string, Promise<void>>();
const cacheAborts = new Set<AbortController>();
let cacheQueue: Promise<unknown> = Promise.resolve();
function enqueueCacheJob<T>(job: () => Promise<T>): Promise<T> {
  const run = cacheQueue.then(job, job);
  cacheQueue = run.catch(() => undefined);
  return run;
}
export async function cacheTrackAudio(
  track: Track,
  quality: StreamQualityPreference = "high",
): Promise<void> {
  if (!settingsStorage.getCacheSongs()) return;
  const running = cacheJobs.get(track.videoId);
  if (running) return running;
  const task = enqueueCacheJob(async () => {
    try {
      if (await getLocalDownloadUri(track.videoId)) return;
      const existing = await getCachedEntry(track.videoId);
      if (existing) {
        void touchCachedTrack(track.videoId);
        return;
      }
      const controller = new AbortController();
      cacheAborts.add(controller);
      const part = new File(cacheDir(), `${sanitizeId(track.videoId)}.part`);
      try {
        const resolved = await resolveAudioStream(track.videoId, quality, {
          skipOffline: true,
          skipCache: true,
          allowChunked: false,
        });
        if (
          resolved.mimeType.startsWith("video/") ||
          resolved.mimeType.includes("mpegURL") ||
          resolved.mimeType.includes("m3u8")
        ) {
          return;
        }
        safeDeleteFile(part);
        await writeChunkedStreamToFile(
          resolved,
          part,
          undefined,
          controller.signal,
        );
        const sizeBytes = part.size ?? 0;
        if (sizeBytes <= 1024) {
          safeDeleteFile(part);
          return;
        }
        const relPath = cacheRelPath(track.videoId, resolved.mimeType);
        const target = new File(Paths.document, relPath);
        if (target.exists) target.delete();
        await part.move(target);
        await upsertTrack(track);
        await saveCachedFile(
          track.videoId,
          relPath,
          resolved.mimeType,
          sizeBytes,
          false,
        );
        void queryClient.invalidateQueries({ queryKey: ["library", "cached"] });
      } catch {
        safeDeleteFile(part);
      } finally {
        cacheAborts.delete(controller);
      }
    } finally {
      cacheJobs.delete(track.videoId);
    }
  });
  cacheJobs.set(track.videoId, task);
  return task;
}
export function cancelCacheJobs(): void {
  for (const controller of cacheAborts) {
    try {
      controller.abort();
    } catch {}
  }
  cacheAborts.clear();
}
export async function clearAllCaches(): Promise<void> {
  cancelCacheJobs();
  await clearAudioCache();
  STREAM_CACHE_META.clear();
  for (const name of ["stream-cache", "playpal-innertube"]) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {}
  }
}
export async function removeOfflineDownload(
  videoId: string,
  localUri?: string,
): Promise<void> {
  if (localUri) {
    try {
      safeDeleteFile(new File(localUri));
    } catch {}
  }
  await deleteDownloadRecord(videoId);
}
