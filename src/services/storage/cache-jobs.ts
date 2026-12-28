import { File, Paths } from "expo-file-system";
import { libraryKeys, queryClient } from "@/lib/query-client";
import {
  cacheDir,
  cacheRelPath,
  getCachedEntry,
  saveCachedFile,
} from "@/services/storage/audio-cache";
import {
  MIN_VALID_AUDIO_BYTES,
  safeDeleteFile,
  sanitizeId,
} from "@/services/storage/file-utils";
import { settingsStorage } from "@/services/storage/settings";
import { resolveAudioStream } from "@/services/ytmusic/stream-resolver";
import type { StreamQualityPreference, Track } from "@/types/music";
import { writeChunkedStreamToFile } from "./chunked-writer";
import {
  deleteAudioCacheEntry,
  getLocalDownloadUri,
  upsertTrack,
} from "./database";
const cacheJobs = new Map<string, Promise<void>>();
const cacheAborts = new Set<AbortController>();
const foregroundAborts = new Set<AbortController>();
let cacheQueue: Promise<unknown> = Promise.resolve();
let cacheEpoch = 0;
let foregroundEpoch = 0;
export function hasActiveCacheJobs(): boolean {
  return cacheJobs.size > 0;
}
export function getForegroundEpoch(): number {
  return foregroundEpoch;
}
export function trackForegroundAbort(controller: AbortController): void {
  foregroundAborts.add(controller);
}
export function untrackForegroundAbort(controller: AbortController): void {
  foregroundAborts.delete(controller);
}
function enqueueCacheJob<T>(job: () => Promise<T>): Promise<T> {
  const run = cacheQueue.then(job, job);
  cacheQueue = run.catch(() => undefined);
  return run;
}
export async function cacheTrackAudio(
  track: Track,
  quality: StreamQualityPreference = "high",
  isOfflineActive: (videoId: string) => boolean = () => false,
): Promise<void> {
  if (!settingsStorage.getCacheSongs()) return;
  const running = cacheJobs.get(track.videoId);
  if (running) return running;
  const jobEpoch = cacheEpoch;
  const task = enqueueCacheJob(async () => {
    try {
      if (jobEpoch !== cacheEpoch) return;
      if (!settingsStorage.getCacheSongs()) return;
      if (isOfflineActive(track.videoId)) return;
      if (await getLocalDownloadUri(track.videoId)) return;
      if (jobEpoch !== cacheEpoch) return;
      if (await getCachedEntry(track.videoId)) return;
      if (jobEpoch !== cacheEpoch) return;
      const controller = new AbortController();
      cacheAborts.add(controller);
      const part = new File(cacheDir(), `${sanitizeId(track.videoId)}.part`);
      let activeTarget: File | null = null;
      try {
        const resolved = await resolveAudioStream(track.videoId, quality, {
          skipOffline: true,
          skipCache: true,
          excludeHls: true,
        });
        if (jobEpoch !== cacheEpoch) return;
        if (resolved.mimeType.startsWith("video/")) return;
        safeDeleteFile(part);
        const sizeBytes = await writeChunkedStreamToFile(
          resolved,
          part,
          controller.signal,
        );
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(part);
          return;
        }
        if (sizeBytes <= MIN_VALID_AUDIO_BYTES) {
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
        await part.move(target, { overwrite: true });
        activeTarget = target;
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(target);
          return;
        }
        await upsertTrack(track);
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(target);
          return;
        }
        await saveCachedFile(
          track.videoId,
          relPath,
          resolved.mimeType,
          sizeBytes,
        );
        if (jobEpoch !== cacheEpoch) {
          safeDeleteFile(target);
          await deleteAudioCacheEntry(track.videoId).catch(() => undefined);
          return;
        }
        void queryClient.invalidateQueries({ queryKey: libraryKeys.cached });
      } catch {
        safeDeleteFile(part);
        if (activeTarget) safeDeleteFile(activeTarget);
      } finally {
        cacheAborts.delete(controller);
      }
    } finally {
      if (cacheJobs.get(track.videoId) === task)
        cacheJobs.delete(track.videoId);
    }
  });
  cacheJobs.set(track.videoId, task);
  return task;
}
function abortAndClear(controllers: Set<AbortController>): void {
  for (const controller of controllers) {
    try {
      controller.abort();
    } catch {}
  }
  controllers.clear();
}
export function cancelCacheJobs(): void {
  cacheEpoch++;
  abortAndClear(cacheAborts);
  cacheJobs.clear();
}
export function cancelAllStreamJobs(): void {
  cancelCacheJobs();
  foregroundEpoch++;
  abortAndClear(foregroundAborts);
}
