import { Directory, File, Paths } from "expo-file-system";
import type { ResolvedStream } from "@/types/music";
import {
  deleteAudioCacheEntry,
  getAudioCacheEntries,
  getAudioCacheEntry,
  getAudioCacheStats,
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
import { settingsStorage } from "./settings";
export const AUDIO_CACHE_DIR = "audio-cache";
export const CACHE_LIMIT_OPTIONS = [
  { key: "512mb", label: "512 MB", bytes: 512 * 1024 * 1024 },
  { key: "1gb", label: "1 GB", bytes: 1024 * 1024 * 1024 },
  { key: "2gb", label: "2 GB", bytes: 2 * 1024 * 1024 * 1024 },
  { key: "5gb", label: "5 GB", bytes: 5 * 1024 * 1024 * 1024 },
  { key: "unlimited", label: "Unlimited", bytes: 0 },
] as const;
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
function fileForRelPath(relPath: string): File {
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
  return getAudioCacheStats().catch(() => ({ bytes: 0, files: 0 }));
}
export async function enforceCacheLimit(): Promise<void> {
  const limit = settingsStorage.getCacheLimitBytes();
  if (limit <= 0) return;
  const stats = await getAudioCacheStats().catch(() => ({
    bytes: 0,
    files: 0,
  }));
  if (stats.bytes <= limit) return;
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
  for (const id of invalidIds)
    await deleteAudioCacheEntry(id).catch(() => undefined);
  if (total <= limit) return;
  for (let i = validEntries.length - 1; i >= 0; i--) {
    if (total <= limit) break;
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
