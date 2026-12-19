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
  getCachedStream,
  saveCachedFile,
  sweepPartFiles,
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
  clearResolvedStreamCache,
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
  cleanupStaleDownloads,
  clearAllDownloadsRecords,
  deleteDownloadRecord,
  getCachedTracksPage,
  getDownloadedTracks,
  getLocalDownloadUri,
  saveDownloadRecord,
  upsertTrack,
} from "./database";
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;
const MAX_STREAM_CACHE_FILES = 15;
const OFFLINE_DOWNLOAD_ACTIVE = new Set<string>();
const STREAM_CACHE_META = new Map<
  string,
  { uri: string; mimeType: string; clientUsed: string }
>();
const INFLIGHT_STREAM_BUFFERS = new Map<string, Promise<ResolvedStream>>();
const cacheJobs = new Map<string, Promise<void>>();
const cacheAborts = new Set<AbortController>();
let cacheQueue: Promise<unknown> = Promise.resolve();
let cacheEpoch = 0;
function createAbortError(message = "Cancelled"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}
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
  isCancelled?: () => boolean,
): Promise<{ targetFile: File; resolved: ResolvedStream; sizeBytes: number }> {
  const failedClients = new Set<string>(excludeClients ?? []);
  const maxAttempts = 6;
  let lastErr: unknown;
  const partFile = new File(dir, `${sanitizeId(videoId)}.part`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (isCancelled?.()) throw createAbortError();
    const resolved = await resolveAudioStream(videoId, quality, {
      forceRefresh: attempt > 0,
      skipOffline: true,
      skipCache: true,
      allowChunked: true,
      excludeClients: [...failedClients],
      excludeMimePrefixes,
    });
    if (isCancelled?.()) throw createAbortError();
    const targetFile = buildAudioFile(dir, videoId, resolved.mimeType);
    if (onTargetChosen && attempt === 0) {
      await onTargetChosen(targetFile, resolved);
    }
    let retriedSameStream = false;
    let failedForStream = false;
    while (!failedForStream) {
      if (isCancelled?.()) throw createAbortError();
      safeDeleteFile(partFile);
      try {
        const sizeBytes = await writeChunkedStreamToFile(
          resolved,
          partFile,
          onProgress,
        );
        if (isCancelled?.()) {
          safeDeleteFile(partFile);
          throw createAbortError();
        }
        if (sizeBytes <= 0) {
          throw new Error("Buffered stream file is empty");
        }
        if (targetFile.exists) targetFile.delete();
        await partFile.move(targetFile);
        return { targetFile, resolved, sizeBytes };
      } catch (err) {
        lastErr = err;
        safeDeleteFile(partFile);
        if (err instanceof Error && err.name === "AbortError") {
          throw err;
        }
        const httpStatus = (err as Error & { httpStatus?: number })?.httpStatus;
        if (httpStatus === 401) {
          throw err;
        }
        const invalidHeader =
          err instanceof Error &&
          err.message.includes("Invalid audio container header");
        if (!retriedSameStream && httpStatus === undefined && !invalidHeader) {
          retriedSameStream = true;
          continue;
        }
        failedClients.add(resolved.clientUsed);
        clearCachedStream(videoId);
        failedForStream = true;
      }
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
  const startEpoch = cacheEpoch;
  const isCancelled = () => startEpoch !== cacheEpoch;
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
      isCancelled,
    );
    if (isCancelled()) {
      safeDeleteFile(targetFile);
      throw createAbortError();
    }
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
      clientUsed: `${resolved.clientUsed}-CACHE`,
      expiresAt: Number.MAX_SAFE_INTEGER,
      isOffline: false,
      contentLength: sizeBytes,
    };
  })();
  INFLIGHT_STREAM_BUFFERS.set(inflightKey, task);
  const cleanup = () => {
    if (INFLIGHT_STREAM_BUFFERS.get(inflightKey) === task) {
      INFLIGHT_STREAM_BUFFERS.delete(inflightKey);
    }
  };
  void task.then(cleanup, cleanup);
  return task;
}
export async function downloadTrackOffline(
  track: Track,
  quality: StreamQualityPreference = "high",
  onProgress?: (progress: number) => void,
): Promise<string> {
  const existingUri = await getLocalDownloadUri(track.videoId);
  if (existingUri) return existingUri;
  OFFLINE_DOWNLOAD_ACTIVE.add(track.videoId);
  const dir = ensureSubdir(Paths.document, "downloads");
  const partFile = new File(dir, `${sanitizeId(track.videoId)}.part`);
  try {
    const cached = await getCachedEntry(track.videoId);
    if (cached) {
      await upsertTrack(track);
      const targetFile = buildAudioFile(dir, track.videoId, cached.mimeType);
      try {
        safeDeleteFile(partFile);
        const source = new File(Paths.document, cached.relPath);
        await source.copy(partFile);
        const sizeBytes = partFile.size ?? cached.sizeBytes;
        if (sizeBytes <= 0) {
          throw new Error("Downloaded audio file is empty");
        }
        if (targetFile.exists) targetFile.delete();
        await partFile.move(targetFile);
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
      } catch (err) {
        safeDeleteFile(partFile);
        throw err;
      }
    }
    await upsertTrack(track);
    let activeFile: File | null = null;
    try {
      const { targetFile, resolved, sizeBytes } =
        await resolveAndWriteWithRetry(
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
      safeDeleteFile(partFile);
      if (activeFile) {
        safeDeleteFile(activeFile);
      }
      await deleteDownloadRecord(track.videoId);
      throw err;
    }
  } finally {
    OFFLINE_DOWNLOAD_ACTIVE.delete(track.videoId);
  }
}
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
  const jobEpoch = cacheEpoch;
  const task = enqueueCacheJob(async () => {
    try {
      if (jobEpoch !== cacheEpoch) return;
      if (OFFLINE_DOWNLOAD_ACTIVE.has(track.videoId)) return;
      if (await getLocalDownloadUri(track.videoId)) return;
      if (jobEpoch !== cacheEpoch) return;
      if (await getCachedStream(track.videoId)) return;
      if (jobEpoch !== cacheEpoch) return;
      const controller = new AbortController();
      cacheAborts.add(controller);
      const part = new File(cacheDir(), `${sanitizeId(track.videoId)}.part`);
      try {
        const resolved = await resolveAudioStream(track.videoId, quality, {
          skipOffline: true,
          skipCache: true,
          allowChunked: false,
        });
        if (jobEpoch !== cacheEpoch) return;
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
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(part);
          return;
        }
        const sizeBytes = part.size ?? 0;
        if (sizeBytes <= 1024) {
          safeDeleteFile(part);
          return;
        }
        if (await getLocalDownloadUri(track.videoId)) {
          safeDeleteFile(part);
          return;
        }
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(part);
          return;
        }
        const relPath = cacheRelPath(track.videoId, resolved.mimeType);
        const target = new File(Paths.document, relPath);
        if (target.exists) target.delete();
        await part.move(target);
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(target);
          return;
        }
        await upsertTrack(track);
        await saveCachedFile(
          track.videoId,
          relPath,
          resolved.mimeType,
          sizeBytes,
        );
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(target);
          return;
        }
        void queryClient.invalidateQueries({ queryKey: ["library", "cached"] });
      } catch {
        safeDeleteFile(part);
      } finally {
        cacheAborts.delete(controller);
      }
    } finally {
      if (cacheJobs.get(track.videoId) === task) {
        cacheJobs.delete(track.videoId);
      }
    }
  });
  cacheJobs.set(track.videoId, task);
  return task;
}
export function cancelCacheJobs(): void {
  cacheEpoch++;
  for (const controller of cacheAborts) {
    try {
      controller.abort();
    } catch {}
  }
  cacheAborts.clear();
}
export async function clearAllCaches(): Promise<void> {
  cancelCacheJobs();
  cacheJobs.clear();
  INFLIGHT_STREAM_BUFFERS.clear();
  clearResolvedStreamCache();
  STREAM_CACHE_META.clear();
  await clearAudioCache();
  for (const name of ["stream-cache", "playpal-innertube"]) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {}
  }
}
export async function sweepIncompleteFiles(): Promise<void> {
  await sweepPartFiles();
  try {
    const dir = new Directory(Paths.document, "downloads");
    if (dir.exists) {
      for (const item of dir.list()) {
        if (item instanceof File && item.name.endsWith(".part")) {
          safeDeleteFile(item);
        }
      }
    }
  } catch {}
  await cleanupStaleDownloads();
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
export async function removeAllOfflineDownloads(): Promise<void> {
  try {
    const dir = ensureSubdir(Paths.document, "downloads");
    for (const item of dir.list()) {
      if (item instanceof File) {
        safeDeleteFile(item);
      }
    }
  } catch {}
  await clearAllDownloadsRecords();
}
export async function hasLocalAudioFile(videoId: string): Promise<boolean> {
  if (await getLocalDownloadUri(videoId)) return true;
  return Boolean(await getCachedEntry(videoId));
}
export async function getOfflinePlayableTracks(): Promise<Track[]> {
  const [downloaded, cached] = await Promise.all([
    getDownloadedTracks().catch(() => []),
    getCachedTracksPage(200, 0).catch(() => []),
  ]);
  const seen = new Set<string>();
  const merged: Track[] = [];
  for (const track of [...downloaded, ...cached]) {
    if (!seen.has(track.videoId)) {
      seen.add(track.videoId);
      merged.push(track);
    }
  }
  return merged;
}