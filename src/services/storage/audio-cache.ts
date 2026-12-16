import { Directory, File, Paths } from "expo-file-system";
import type { ResolvedStream } from "@/types/music";
import {
  deleteAudioCacheEntry,
  getAudioCacheEntries,
  getAudioCacheEntry,
  setAudioCachePinned,
  touchAudioCacheEntry,
  upsertAudioCacheEntry,
  type AudioCacheEntry,
} from "./database";
import {
  ensureSubdir,
  extensionForMime,
  safeDeleteFile,
  sanitizeId,
} from "./file-utils";
export const AUDIO_CACHE_DIR = "audio-cache";
export const MAX_AUDIO_CACHE_BYTES = 2 * 1024 * 1024 * 1024;
const MIN_VALID_BYTES = 1024;
export function cacheDir(): Directory {
  return ensureSubdir(Paths.document, AUDIO_CACHE_DIR);
}
export function cacheRelPath(videoId: string, mimeType: string): string {
  return `${AUDIO_CACHE_DIR}/${sanitizeId(videoId)}.${extensionForMime(mimeType)}`;
}
export function fileForRelPath(relPath: string): File {
  return new File(Paths.document, relPath);
}
function fileIsValid(entry: AudioCacheEntry): boolean {
  try {
    const file = fileForRelPath(entry.relPath);
    return file.exists && (file.size ?? 0) > MIN_VALID_BYTES;
  } catch {
    return false;
  }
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
  return {
    videoId,
    url: fileForRelPath(entry.relPath).uri,
    mimeType: entry.mimeType,
    bitrate: 128_000,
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
  pinned = false,
): Promise<void> {
  const now = Date.now();
  await upsertAudioCacheEntry({
    videoId,
    relPath,
    mimeType,
    sizeBytes,
    pinned,
    cachedAt: now,
    lastPlayedAt: now,
  });
  await enforceCacheLimit();
}
export async function touchCachedTrack(videoId: string): Promise<void> {
  try {
    await touchAudioCacheEntry(videoId);
  } catch {}
}
export async function pinCachedTrack(
  videoId: string,
  pinned: boolean,
): Promise<void> {
  try {
    await setAudioCachePinned(videoId, pinned);
  } catch {}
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
export async function sweepPartFiles(): Promise<void> {
  try {
    const dir = cacheDir();
    for (const item of dir.list()) {
      if (item instanceof File && item.name.endsWith(".part")) {
        safeDeleteFile(item);
      }
    }
  } catch {}
}
export async function enforceCacheLimit(): Promise<void> {
  const entries = await getAudioCacheEntries().catch(() => []);
  let total = entries.reduce(
    (sum, entry) => (fileIsValid(entry) ? sum + entry.sizeBytes : sum),
    0,
  );
  if (total <= MAX_AUDIO_CACHE_BYTES) return;
  const oldestFirst = [...entries].sort(
    (a, b) => a.lastPlayedAt - b.lastPlayedAt,
  );
  for (const entry of oldestFirst) {
    if (total <= MAX_AUDIO_CACHE_BYTES) break;
    if (entry.pinned) continue;
    if (!fileIsValid(entry)) {
      await deleteAudioCacheEntry(entry.videoId).catch(() => undefined);
      continue;
    }
    safeDeleteFile(fileForRelPath(entry.relPath));
    total -= entry.sizeBytes;
    await deleteAudioCacheEntry(entry.videoId).catch(() => undefined);
  }
}
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb.toFixed(1)} MB`;
}
export async function clearAudioCache(): Promise<void> {
  const entries = await getAudioCacheEntries().catch(() => []);
  for (const entry of entries) {
    if (entry.pinned) continue;
    safeDeleteFile(fileForRelPath(entry.relPath));
    await deleteAudioCacheEntry(entry.videoId).catch(() => undefined);
  }
}
