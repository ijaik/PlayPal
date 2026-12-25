import { Directory, File } from "expo-file-system";
export const MIN_VALID_AUDIO_BYTES = 1024;
export function sanitizeId(id: string, allowDot = false): string {
  return allowDot
    ? id.replace(/[^a-zA-Z0-9._-]/g, "_")
    : id.replace(/[^a-zA-Z0-9_-]/g, "_");
}
function extensionForMime(mimeType: string): string {
  if (mimeType.includes("webm") || mimeType.includes("opus")) return "webm";
  if (mimeType.includes("video/mp4")) return "mp4";
  return "m4a";
}
export function ensureSubdir(base: Directory, name: string): Directory {
  const dir = new Directory(base, name);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}
export function audioFileName(videoId: string, mimeType: string): string {
  return `${sanitizeId(videoId)}.${extensionForMime(mimeType)}`;
}
export function buildAudioFile(
  dir: Directory,
  videoId: string,
  mimeType: string,
): File {
  return new File(dir, audioFileName(videoId, mimeType));
}
export function safeDeleteFile(file: File): void {
  try {
    if (!file.exists) return;
    file.delete();
  } catch {}
}
export function isValidAudioFile(
  file: File,
  minBytes = MIN_VALID_AUDIO_BYTES,
): boolean {
  try {
    return file.exists && (file.size ?? 0) > minBytes;
  } catch {
    return false;
  }
}
export function pruneDirectoryByMaxFiles(
  dir: Directory,
  maxFiles: number,
  shouldSkip?: (file: File) => boolean,
): string[] {
  const deletedUris: string[] = [];
  try {
    const files = dir
      .list()
      .filter((entry): entry is File => entry instanceof File && !shouldSkip?.(entry));
    if (files.length <= maxFiles) return deletedUris;
    const sorted = files
      .map((file) => {
        let modified = 0;
        try {
          modified = file.lastModified ?? 0;
        } catch {}
        return { file, modified };
      })
      .sort((a, b) => a.modified - b.modified);
    const excess = sorted.length - maxFiles;
    for (let i = 0; i < excess; i++) {
      deletedUris.push(sorted[i].file.uri);
      safeDeleteFile(sorted[i].file);
    }
  } catch {}
  return deletedUris;
}
