import { Directory, File, Paths } from "expo-file-system";
import { createAbortError } from "@/lib/http";
import {
  AUDIO_CACHE_DIR,
  clearAudioCache,
  getCachedEntry,
} from "@/services/storage/audio-cache";
import {
  buildAudioFile,
  ensureSubdir,
  isValidAudioFile,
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
  getForegroundEpoch,
  hasActiveCacheJobs,
  trackForegroundAbort,
  untrackForegroundAbort,
} from "./cache-jobs";
import { writeChunkedStreamToFile } from "./chunked-writer";
import {
  cleanupStaleDownloads,
  clearAllDownloadsRecords,
  deleteDownloadRecord,
  getCachedOnlyTracksWithPaths,
  getDownloadedTracks,
  getLocalDownloadUri,
  pruneInvalidAudioCache,
  saveDownloadRecord,
  upsertTrack,
} from "./database";
export { cancelCacheJobs, writeChunkedStreamToFile };
const MAX_STREAM_CACHE_FILES = 15;
const BOOT_TIME = Date.now();
const OFFLINE_DOWNLOAD_JOBS = new Map<string, Promise<string>>();
const OFFLINE_DOWNLOAD_ABORTS = new Map<string, AbortController>();
let offlineDownloadEpoch = 0;
let getActiveStreamUri: () => string | null = () => null;
let onLocalAudioRemoved: ((videoId?: string) => void) | null = null;
export function setActiveStreamUriProvider(
  provider: () => string | null,
): void {
  getActiveStreamUri = provider;
}
export function setOnLocalAudioRemoved(
  listener: (videoId?: string) => void,
): void {
  onLocalAudioRemoved = listener;
}
function tempPartFile(dir: Directory, videoId: string): File {
  return new File(
    dir,
    `${sanitizeId(videoId)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.part`,
  );
}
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
  onTargetChosen?: (
    targetFile: File,
    resolved: ResolvedStream,
  ) => Promise<void>,
  excludeMimePrefixes?: string[],
  isCancelled?: () => boolean,
  signal?: AbortSignal,
): Promise<{ targetFile: File; resolved: ResolvedStream; sizeBytes: number }> {
  const failedClients = new Set<string>(excludeClients ?? []);
  const maxAttempts = 6;
  let lastErr: unknown;
  let lastTargetUri: string | null = null;
  const partFile = tempPartFile(dir, videoId);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (isCancelled?.() || signal?.aborted) throw createAbortError("Cancelled");
    const resolved = await resolveAudioStream(videoId, quality, {
      forceRefresh: attempt > 0,
      skipOffline: true,
      skipCache: true,
      excludeHls: true,
      excludeClients: [...failedClients],
      excludeMimePrefixes,
    });
    if (isCancelled?.() || signal?.aborted) throw createAbortError("Cancelled");
    const targetFile = buildAudioFile(dir, videoId, resolved.mimeType);
    if (onTargetChosen && targetFile.uri !== lastTargetUri) {
      if (lastTargetUri) {
        try {
          safeDeleteFile(new File(lastTargetUri));
        } catch {}
      }
      lastTargetUri = targetFile.uri;
      await onTargetChosen(targetFile, resolved);
    }
    let retriedSameStream = false;
    let failedForStream = false;
    while (!failedForStream) {
      if (isCancelled?.() || signal?.aborted)
        throw createAbortError("Cancelled");
      safeDeleteFile(partFile);
      try {
        const sizeBytes = await writeChunkedStreamToFile(
          resolved,
          partFile,
          signal,
        );
        if (isCancelled?.() || signal?.aborted) {
          safeDeleteFile(partFile);
          throw createAbortError("Cancelled");
        }
        if (sizeBytes <= 0) throw new Error("Buffered stream file is empty");
        await partFile.move(targetFile, { overwrite: true });
        return { targetFile, resolved, sizeBytes };
      } catch (err) {
        lastErr = err;
        safeDeleteFile(partFile);
        if (err instanceof Error && err.name === "AbortError") throw err;
        const httpStatus = (err as Error & { httpStatus?: number })?.httpStatus;
        if (httpStatus === 401) throw err;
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
    if (isValidAudioFile(new File(existing.uri))) {
      return {
        videoId,
        url: existing.uri,
        mimeType: existing.mimeType,
        clientUsed: `${existing.clientUsed}-CACHE`,
        expiresAt: Number.MAX_SAFE_INTEGER,
        isOffline: false,
      };
    }
    STREAM_CACHE_META.delete(videoId);
  }
  const inflightKey = `${videoId}:${quality}:${(excludeClients ?? []).slice().sort().join(",")}:${(excludeMimePrefixes ?? []).slice().sort().join(",")}`;
  const inflight = INFLIGHT_STREAM_BUFFERS.get(inflightKey);
  if (inflight) return inflight;
  const startEpoch = getForegroundEpoch();
  const isCancelled = () => startEpoch !== getForegroundEpoch();
  const task = (async (): Promise<ResolvedStream> => {
    const controller = new AbortController();
    trackForegroundAbort(controller);
    try {
      const dir = ensureSubdir(Paths.cache, "stream-cache");
      const { targetFile, resolved, sizeBytes } =
        await resolveAndWriteWithRetry(
          videoId,
          quality,
          dir,
          excludeClients,
          undefined,
          excludeMimePrefixes,
          isCancelled,
          controller.signal,
        );
      if (isCancelled()) {
        safeDeleteFile(targetFile);
        throw createAbortError("Cancelled");
      }
      if (sizeBytes <= MIN_VALID_AUDIO_BYTES) {
        safeDeleteFile(targetFile);
        throw new Error("Buffered stream file is empty");
      }
      STREAM_CACHE_META.set(videoId, {
        uri: targetFile.uri,
        mimeType: resolved.mimeType,
        clientUsed: resolved.clientUsed,
      });
      const activeUri = getActiveStreamUri();
      const prunedUris = pruneDirectoryByMaxFiles(
        dir,
        MAX_STREAM_CACHE_FILES,
        (file) =>
          file.name.endsWith(".part") ||
          (activeUri !== null && file.uri === activeUri),
      );
      if (prunedUris.length > 0) {
        const deleted = new Set(prunedUris);
        for (const [key, meta] of STREAM_CACHE_META)
          if (deleted.has(meta.uri)) STREAM_CACHE_META.delete(key);
      }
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
      untrackForegroundAbort(controller);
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
): Promise<string> {
  const inflight = OFFLINE_DOWNLOAD_JOBS.get(track.videoId);
  if (inflight) return inflight;
  const existingUri = await getLocalDownloadUri(track.videoId);
  if (existingUri) return existingUri;
  const downloadEpoch = offlineDownloadEpoch;
  const controller = new AbortController();
  const isCancelled = () =>
    controller.signal.aborted || downloadEpoch !== offlineDownloadEpoch;
  OFFLINE_DOWNLOAD_ABORTS.set(track.videoId, controller);
  const task = (async (): Promise<string> => {
    const dir = ensureSubdir(Paths.document, "downloads");
    const partFile = tempPartFile(dir, track.videoId);
    try {
      const cached = await getCachedEntry(track.videoId);
      if (cached && !isCancelled()) {
        await upsertTrack(track);
        const targetFile = buildAudioFile(dir, track.videoId, cached.mimeType);
        let movedTarget: File | null = null;
        try {
          safeDeleteFile(partFile);
          const source = new File(Paths.document, cached.relPath);
          await source.copy(partFile);
          if (isCancelled()) {
            safeDeleteFile(partFile);
            throw createAbortError("Cancelled");
          }
          const sizeBytes = partFile.size ?? cached.sizeBytes;
          if (sizeBytes <= MIN_VALID_AUDIO_BYTES)
            throw new Error("Downloaded audio file is empty");
          await partFile.move(targetFile, { overwrite: true });
          movedTarget = targetFile;
          if (isCancelled()) {
            safeDeleteFile(targetFile);
            throw createAbortError("Cancelled");
          }
          await saveDownloadRecord({
            videoId: track.videoId,
            localUri: targetFile.uri,
            mimeType: cached.mimeType,
            sizeBytes,
            status: "completed",
            progress: 1,
            downloadedAt: Date.now(),
          });
          return targetFile.uri;
        } catch (err) {
          safeDeleteFile(partFile);
          if (movedTarget) safeDeleteFile(movedTarget);
          if (err instanceof Error && err.name === "AbortError") throw err;
        }
      }
      if (isCancelled()) throw createAbortError("Cancelled");
      await upsertTrack(track);
      if (isCancelled()) throw createAbortError("Cancelled");
      let activeFile: File | null = null;
      try {
        const { targetFile, resolved, sizeBytes } =
          await resolveAndWriteWithRetry(
            track.videoId,
            quality,
            dir,
            undefined,
            async (file, res) => {
              if (isCancelled()) throw createAbortError("Cancelled");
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
            },
            undefined,
            isCancelled,
            controller.signal,
          );
        activeFile = targetFile;
        if (isCancelled()) {
          safeDeleteFile(targetFile);
          throw createAbortError("Cancelled");
        }
        if (sizeBytes <= MIN_VALID_AUDIO_BYTES)
          throw new Error("Downloaded audio file is empty");
        await saveDownloadRecord({
          videoId: track.videoId,
          localUri: targetFile.uri,
          mimeType: resolved.mimeType,
          sizeBytes,
          status: "completed",
          progress: 1,
          downloadedAt: Date.now(),
        });
        return targetFile.uri;
      } catch (err) {
        safeDeleteFile(partFile);
        if (activeFile) safeDeleteFile(activeFile);
        await deleteDownloadRecord(track.videoId);
        throw err;
      }
    } finally {
      if (OFFLINE_DOWNLOAD_ABORTS.get(track.videoId) === controller)
        OFFLINE_DOWNLOAD_ABORTS.delete(track.videoId);
    }
  })();
  OFFLINE_DOWNLOAD_JOBS.set(track.videoId, task);
  const cleanup = () => {
    if (OFFLINE_DOWNLOAD_JOBS.get(track.videoId) === task)
      OFFLINE_DOWNLOAD_JOBS.delete(track.videoId);
  };
  void task.then(cleanup, cleanup);
  return task;
}
export function cacheTrackAudio(
  track: Track,
  quality: StreamQualityPreference = "high",
): Promise<void> {
  return runCacheTrackAudio(track, quality, (id) =>
    OFFLINE_DOWNLOAD_JOBS.has(id),
  );
}
export async function clearAllCaches(): Promise<void> {
  cancelCacheJobs(true);
  INFLIGHT_STREAM_BUFFERS.clear();
  clearResolvedStreamCache();
  STREAM_CACHE_META.clear();
  onLocalAudioRemoved?.();
  await clearAudioCache();
  for (const name of ["stream-cache", "playpal-innertube"]) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {}
  }
}
export async function sweepIncompleteFiles(
  olderThanMs = BOOT_TIME,
): Promise<boolean> {
  let didMutate = false;
  const targets: [Directory, boolean][] = [
    [new Directory(Paths.document, AUDIO_CACHE_DIR), hasActiveCacheJobs()],
    [
      new Directory(Paths.document, "downloads"),
      OFFLINE_DOWNLOAD_JOBS.size > 0,
    ],
    [
      new Directory(Paths.cache, "stream-cache"),
      INFLIGHT_STREAM_BUFFERS.size > 0,
    ],
  ];
  for (const [dir, active] of targets) {
    if (active) continue;
    try {
      if (!dir.exists) continue;
      for (const item of dir.list()) {
        if (!(item instanceof File) || !item.name.endsWith(".part")) continue;
        const modified = item.lastModified;
        if (modified !== null && modified < olderThanMs) {
          safeDeleteFile(item);
          didMutate = true;
        }
      }
    } catch {}
  }
  const activeIds = new Set(OFFLINE_DOWNLOAD_JOBS.keys());
  const cleanedDownloads = await cleanupStaleDownloads(olderThanMs, activeIds);
  const cleanedCache = await pruneInvalidAudioCache();
  return didMutate || cleanedDownloads || cleanedCache;
}
export async function removeOfflineDownload(
  videoId: string,
  localUri?: string,
): Promise<void> {
  const inflight = OFFLINE_DOWNLOAD_JOBS.get(videoId);
  OFFLINE_DOWNLOAD_ABORTS.get(videoId)?.abort();
  if (inflight) await inflight.catch(() => undefined);
  const uri = localUri ?? (await getLocalDownloadUri(videoId));
  if (uri) {
    try {
      safeDeleteFile(new File(uri));
    } catch {}
  }
  await deleteDownloadRecord(videoId);
  onLocalAudioRemoved?.(videoId);
}
export async function removeAllOfflineDownloads(): Promise<void> {
  offlineDownloadEpoch++;
  const inflight = [...OFFLINE_DOWNLOAD_JOBS.values()];
  for (const controller of OFFLINE_DOWNLOAD_ABORTS.values()) controller.abort();
  OFFLINE_DOWNLOAD_ABORTS.clear();
  if (inflight.length > 0) await Promise.allSettled(inflight);
  try {
    const dir = new Directory(Paths.document, "downloads");
    if (dir.exists) {
      for (const item of dir.list())
        if (item instanceof File) safeDeleteFile(item);
    }
  } catch {}
  await clearAllDownloadsRecords();
  onLocalAudioRemoved?.();
}
export async function hasLocalAudioFile(videoId: string): Promise<boolean> {
  if (await getLocalDownloadUri(videoId)) return true;
  return Boolean(await getCachedEntry(videoId));
}
export async function getOfflinePlayableTracks(): Promise<Track[]> {
  const [downloaded, cachedRows] = await Promise.all([
    getDownloadedTracks().catch(() => []),
    getCachedOnlyTracksWithPaths().catch(() => []),
  ]);
  const seen = new Set<string>();
  const merged: Track[] = [];
  for (const track of downloaded) {
    if (!seen.has(track.videoId)) {
      seen.add(track.videoId);
      merged.push(track);
    }
  }
  for (const { track, relPath } of cachedRows) {
    if (seen.has(track.videoId)) continue;
    if (!isValidAudioFile(new File(Paths.document, relPath))) continue;
    seen.add(track.videoId);
    merged.push(track);
  }
  return merged;
}
