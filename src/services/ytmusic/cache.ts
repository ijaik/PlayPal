import { Directory, File, Paths } from "expo-file-system";
import type { Types } from "youtubei.js/react-native";
import { warnDev } from "@/lib/dev-warn";
import {
  pruneDirectoryByMaxFiles,
  safeDeleteFile,
  sanitizeCacheKey,
} from "@/services/storage/file-utils";
const MAX_CACHED_PLAYER_FILES = 2;
export class PlayPalInnertubeCache implements Types.ICache {
  readonly cache_dir: string;
  private readonly dir: Directory;
  constructor(folderName = "playpal-innertube") {
    this.dir = new Directory(Paths.cache, folderName);
    this.cache_dir = this.dir.uri;
  }
  private ensureDir(): void {
    if (!this.dir.exists) {
      this.dir.create({ intermediates: true, idempotent: true });
    }
  }
  private safeFile(key: string): File {
    return new File(this.dir, sanitizeCacheKey(key));
  }
  async get(key: string): Promise<ArrayBuffer | undefined> {
    try {
      const file = this.safeFile(key);
      if (!file.exists) return undefined;
      const bytes = await file.bytes();
      if (
        bytes.byteOffset === 0 &&
        bytes.byteLength === bytes.buffer.byteLength
      )
        return bytes.buffer;
      return bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      );
    } catch (err) {
      warnDev("innertubeCache.get", err);
      return undefined;
    }
  }
  async set(key: string, value: ArrayBuffer): Promise<void> {
    try {
      this.ensureDir();
      const file = this.safeFile(key);
      if (!file.exists) {
        file.create({ overwrite: true });
      }
      await file.write(new Uint8Array(value));
      pruneDirectoryByMaxFiles(this.dir, MAX_CACHED_PLAYER_FILES);
    } catch (err) {
      warnDev("innertubeCache.set", err);
    }
  }
  async remove(key: string): Promise<void> {
    safeDeleteFile(this.safeFile(key));
  }
  clear(): void {
    try {
      if (this.dir.exists) this.dir.delete();
    } catch (err) {
      warnDev("innertubeCache.clear", err);
    }
  }
}
