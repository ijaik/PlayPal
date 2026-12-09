import { Directory, File, Paths } from 'expo-file-system';
import type { Types } from 'youtubei.js/react-native';
const MAX_CACHED_PLAYER_FILES = 2;
export class PlayPalInnertubeCache implements Types.ICache {
  readonly cache_dir: string;
  private readonly dir: Directory;
  private dirReady = false;
  constructor(folderName = 'playpal-innertube') {
    this.dir = new Directory(Paths.cache, folderName);
    this.cache_dir = this.dir.uri;
  }
  private ensureDir(): void {
    if (this.dirReady) return;
    if (!this.dir.exists) {
      this.dir.create({ intermediates: true, idempotent: true });
    }
    this.dirReady = true;
  }
  private safeFile(key: string): File {
    const sanitized = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    return new File(this.dir, sanitized);
  }
  private pruneOldFiles(): void {
    try {
      const files = this.dir.list().filter((entry): entry is File => entry instanceof File);
      if (files.length <= MAX_CACHED_PLAYER_FILES) return;
      const sorted = files
        .map((file) => {
          let modified = 0;
          try {
            modified = file.info().modificationTime ?? 0;
          } catch {
          }
          return { file, modified };
        })
        .sort((a, b) => a.modified - b.modified);
      const excess = sorted.length - MAX_CACHED_PLAYER_FILES;
      for (let i = 0; i < excess; i++) {
        try {
          sorted[i].file.delete();
        } catch {
        }
      }
    } catch {
    }
  }
  async get(key: string): Promise<ArrayBuffer | undefined> {
    try {
      this.ensureDir();
      const file = this.safeFile(key);
      if (!file.exists) {
        return undefined;
      }
      const bytes = await file.bytes();
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    } catch {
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
      this.pruneOldFiles();
    } catch {
    }
  }
  async remove(key: string): Promise<void> {
    try {
      const file = this.safeFile(key);
      if (file.exists) {
        file.delete();
      }
    } catch {
    }
  }
}
