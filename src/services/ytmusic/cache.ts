import { Directory, File, Paths } from 'expo-file-system';
import type { Types } from 'youtubei.js/react-native';

/**
 * Persistent ICache implementation backed by Expo FileSystem (SDK 58 OOP API).
 * Replaces youtubei.js's built-in react-native cache, which assumes legacy MMKV v2 APIs.
 */
export class PlayPalInnertubeCache implements Types.ICache {
  readonly cache_dir: string;
  private readonly dir: Directory;

  constructor(folderName = 'playpal-innertube') {
    this.dir = new Directory(Paths.cache, folderName);
    this.cache_dir = this.dir.uri;
  }

  private ensureDir(): void {
    if (!this.dir.exists) {
      this.dir.create({ intermediates: true, idempotent: true });
    }
  }

  private safeFile(key: string): File {
    const sanitized = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    return new File(this.dir, sanitized);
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
    } catch {
      // Cache writes are best-effort and must not block Innertube requests.
    }
  }

  async remove(key: string): Promise<void> {
    try {
      const file = this.safeFile(key);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Best-effort cleanup.
    }
  }
}
