import { Directory, File, Paths } from "expo-file-system";
import { createAbortError } from "@/lib/http";
import {
  clearAudioCache,
  getCachedEntry,
  sweepPartFiles,
} from "@/services/storage/audio-cache";
import {
  buildAudioFile,
  ensureSubdir,
  MIN_VALID_AUDIO_BYTES,
  pruneDirectoryByMaxFiles,
  safeDeleteFile,
  sanitizeId,
} from "@/services/storage/file-utils";
import {
  clearCachedStream,
  clearResolvedStreamCache,
  resolveAudioStream,
} from "@/services/ytmusic/stream-resolver";
import type {
  ResolvedStream,
  StreamQualityPreference,
  Track,
} from "@/types/music";
import {
  cacheTrackAudio as runCacheTrackAudio,
  cancelCacheJobs,
  getCacheEpoch,
  trackCacheAbort,
  untrackCacheAbort,
} from "./cache-jobs";
import { writeChunkedStreamToFile } from "./chunked-writer";
import {
  cleanupStaleDownloads,
  clearAllDownloadsRecords,
  deleteDownloadRecord,
  getCachedTracksPage,
  getDownloadedTracks,
  getLocalDownloadUri,
  pruneInvalidAudioCache,
  saveDownloadRecord,
  upsertTrack,
} from "./database";
export { cancelCacheJobs, writeChunkedStreamToFile };
const MAX_STREAM_CACHE_FILES = 15;
const OFFLINE_DOWNLOAD_ACTIVE = new Set<string>();
const STREAM_CACHE_META = new Map<
  string,
  { uri: string; mimeType: string; clientUsed: string }
>();
const INFLIGHT_STREAM_BUFFERS = new Map<string, Promise<ResolvedStream>>();
export function evictCachedStream(videoId: string): void {
  STREAM_CACHE_META.delete(videoId);
  try {
    const dir = ensureSubdir(Paths.cache, "stream-cache");
    for (const mime of ["audio/mp4", "video/mp4", "audio/webm"])
      safeDeleteFile(buildAudioFile(dir, videoId, mime));
  } catch {}
}
async function resolveAndWriteWithRetry(
  videoId: string,
  quality: StreamQualityPreference,
  dir: Directory,
  excludeClients?: string[],
  onProgress?: (progress: number) => void,
  onTargetChosen?: (targetFile: File, resolved: ResolvedStream) => Promise<void>,
  excludeMimePrefixes?: string[],
  isCancelled?: () => boolean,
  signal?: AbortSignal,
): Promise<{ targetFile: File; resolved: ResolvedStream; sizeBytes: number }> {
  const failedClients = new Set<string>(excludeClients ?? []);
  const maxAttempts = 6;
  let lastErr: unknown;
  const partFile = new File(dir, `${sanitizeId(videoId)}.part`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (isCancelled?.() || signal?.aborted) throw createAbortError("Cancelled");
    const resolved = await resolveAudioStream(videoId, quality, {
      forceRefresh: attempt > 0,
      skipOffline: true,
      skipCache: true,
      allowChunked: true,
      excludeClients: [...failedClients],
      excludeMimePrefixes,
    });
    if (isCancelled?.() || signal?.aborted) throw createAbortError("Cancelled");
    const targetFile = buildAudioFile(dir, videoId, resolved.mimeType);
    if (onTargetChosen && attempt === 0) await onTargetChosen(targetFile, resolved);
    let retriedSameStream = false;
    let failedForStream = false;
    while (!failedForStream) {
      if (isCancelled?.() || signal?.aborted) throw createAbortError("Cancelled");
      safeDeleteFile(partFile);
      try {
        const sizeBytes = await writeChunkedStreamToFile(
          resolved,
          partFile,
          onProgress,
          signal,
        );
        if (isCancelled?.() || signal?.aborted) {
          safeDeleteFile(partFile);
          throw createAbortError("Cancelled");
        }
        if (sizeBytes <= 0) throw new Error("Buffered stream file is empty");
        if (targetFile.exists) targetFile.delete();
        await partFile.move(targetFile);
        return { targetFile, resolved, sizeBytes };
      } catch (err) {
        lastErr = err;
        safeDeleteFile(partFile);
        if (err instanceof Error && err.name === "AbortError") throw err;
        const httpStatus = (err as Error & { httpStatus?: number })?.httpStatus;
        if (httpStatus === 401) throw err;
        const invalidHeader =
          err instanceof Error && err.message.includes("Invalid audio container header");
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
    if (existingFile.exists && (existingFile.size ?? 0) > MIN_VALID_AUDIO_BYTES) {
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
  if (inflight) return inflight;
  const startEpoch = getCacheEpoch();
  const isCancelled = () => startEpoch !== getCacheEpoch();
  const task = (async (): Promise<ResolvedStream> => {
    const controller = new AbortController();
    trackCacheAbort(controller);
    try {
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
        controller.signal,
      );
      if (isCancelled()) {
        safeDeleteFile(targetFile);
        throw createAbortError("Cancelled");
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
    } finally {
      untrackCacheAbort(controller);
    }
  })();
  INFLIGHT_STREAM_BUFFERS.set(inflightKey, task);
  const cleanup = () => {
    if (INFLIGHT_STREAM_BUFFERS.get(inflightKey) === task)
      INFLIGHT_STREAM_BUFFERS.delete(inflightKey);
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
        if (sizeBytes <= 0) throw new Error("Downloaded audio file is empty");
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
      if (sizeBytes <= 0) throw new Error("Downloaded audio file is empty");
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
      if (activeFile) safeDeleteFile(activeFile);
      await deleteDownloadRecord(track.videoId);
      throw err;
    }
  } finally {
    OFFLINE_DOWNLOAD_ACTIVE.delete(track.videoId);
  }
}
export function cacheTrackAudio(
  track: Track,
  quality: StreamQualityPreference = "high",
): Promise<void> {
  return runCacheTrackAudio(track, quality, (id) => OFFLINE_DOWNLOAD_ACTIVE.has(id));
}
export async function clearAllCaches(): Promise<void> {
  cancelCacheJobs();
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
      for (const item of dir.list())
        if (item instanceof File && item.name.endsWith(".part")) safeDeleteFile(item);
    }
  } catch {}
  await cleanupStaleDownloads();
  await pruneInvalidAudioCache();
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
    for (const item of dir.list())
      if (item instanceof File) safeDeleteFile(item);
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
