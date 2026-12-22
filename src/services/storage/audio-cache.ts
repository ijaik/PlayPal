import { Directory, File, Paths } from "expo-file-system";
import type { ResolvedStream } from "@/types/music";
import {
  deleteAudioCacheEntry,
  getAudioCacheEntries,
  getAudioCacheEntry,
  touchAudioCacheEntry,
  upsertAudioCacheEntry,
  type AudioCacheEntry,
} from "./database";
import {
  audioFileName,
  ensureSubdir,
  isValidAudioFile,
  safeDeleteFile,
} from "./file-utils";
export const AUDIO_CACHE_DIR = "audio-cache";
export const MAX_AUDIO_CACHE_BYTES = 2 * 1024 * 1024 * 1024;
let pinnedVideoId: string | null = null;
export function setPinnedCachedTrack(videoId: string | null): void {
  pinnedVideoId = videoId;
}
export function cacheDir(): Directory {
  return ensureSubdir(Paths.document, AUDIO_CACHE_DIR);
}
export function cacheRelPath(videoId: string, mimeType: string): string {
  return `${AUDIO_CACHE_DIR}/${audioFileName(videoId, mimeType)}`;
}
export function fileForRelPath(relPath: string): File {
  return new File(Paths.document, relPath);
}
function fileIsValid(entry: AudioCacheEntry): boolean {
  return isValidAudioFile(fileForRelPath(entry.relPath));
}
export async function getCachedEntry(
  videoId: string,
): Promise<AudioCacheEntry | null> {
  try {
    const entry = await getAudioCacheEntry(videoId);
    if (!entry) return null;
    if (!fileIsValid(entry)) {
      await deleteAudioCacheEntry(videoId);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}
export async function getCachedStream(
  videoId: string,
): Promise<ResolvedStream | null> {
  const entry = await getCachedEntry(videoId);
  if (!entry) return null;
  void touchAudioCacheEntry(videoId).catch(() => {});
  return {
    videoId,
    url: fileForRelPath(entry.relPath).uri,
    mimeType: entry.mimeType,
    clientUsed: "CACHE",
    expiresAt: Number.MAX_SAFE_INTEGER,
    isOffline: false,
    contentLength: entry.sizeBytes,
  };
}
export async function saveCachedFile(
  videoId: string,
  relPath: string,
  mimeType: string,
  sizeBytes: number,
): Promise<void> {
  const now = Date.now();
  await upsertAudioCacheEntry({
    videoId,
    relPath,
    mimeType,
    sizeBytes,
    cachedAt: now,
    lastPlayedAt: now,
  });
  await enforceCacheLimit();
}
export async function removeCachedEntry(videoId: string): Promise<void> {
  const entry = await getAudioCacheEntry(videoId).catch(() => null);
  if (entry) {
    safeDeleteFile(fileForRelPath(entry.relPath));
  }
  await deleteAudioCacheEntry(videoId).catch(() => undefined);
}
export async function getAudioCacheUsage(): Promise<{
  bytes: number;
  files: number;
}> {
  const entries = await getAudioCacheEntries().catch(() => []);
  let bytes = 0;
  let files = 0;
  for (const entry of entries) {
    if (!fileIsValid(entry)) continue;
    bytes += entry.sizeBytes;
    files += 1;
  }
  return { bytes, files };
}
export async function enforceCacheLimit(): Promise<void> {
  const entries = await getAudioCacheEntries().catch(() => []);
  const validEntries: AudioCacheEntry[] = [];
  const invalidIds: string[] = [];
  let total = 0;
  for (const entry of entries) {
    if (fileIsValid(entry)) {
      validEntries.push(entry);
      total += entry.sizeBytes;
    } else invalidIds.push(entry.videoId);
  }
  if (total <= MAX_AUDIO_CACHE_BYTES) return;
  for (const id of invalidIds)
    await deleteAudioCacheEntry(id).catch(() => undefined);
  for (let i = validEntries.length - 1; i >= 0; i--) {
    if (total <= MAX_AUDIO_CACHE_BYTES) break;
    const entry = validEntries[i];
    if (entry.videoId === pinnedVideoId) continue;
    safeDeleteFile(fileForRelPath(entry.relPath));
    total -= entry.sizeBytes;
    await deleteAudioCacheEntry(entry.videoId).catch(() => undefined);
  }
}
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  if (mb >= 1024) return `${Number((mb / 1024).toFixed(1))} GB`;
  return `${mb.toFixed(1)} MB`;
}
export async function clearAudioCache(): Promise<void> {
  const entries = await getAudioCacheEntries().catch(() => []);
  for (const entry of entries) {
    safeDeleteFile(fileForRelPath(entry.relPath));
    await deleteAudioCacheEntry(entry.videoId).catch(() => undefined);
  }
  try {
    const dir = cacheDir();
    for (const item of dir.list()) {
      if (item instanceof File) {
        safeDeleteFile(item);
      }
    }
  } catch {}
}
