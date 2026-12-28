import Storage from "expo-sqlite/kv-store";
import { warnDev } from "@/lib/dev-warn";
import type {
  StreamQualityPreference,
  ThemePreference,
  Track,
} from "@/types/music";
const memoryFallback = new Map<string, string | null>();
const MAX_QUEUE_SNAPSHOT_TRACKS = 50;
const QUEUE_PERSIST_DEBOUNCE_MS = 500;
export const DEFAULT_CACHE_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;
let queuePersistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingQueueRef: Track[] | null = null;
let pendingQueueIndex = 0;
function readRaw(key: string): string | null {
  if (memoryFallback.has(key)) return memoryFallback.get(key) ?? null;
  try {
    const val = Storage.getItemSync(key);
    memoryFallback.set(key, val);
    return val;
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}
function writeRaw(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    Storage.setItemSync(key, value);
  } catch (err) {
    warnDev(`settings.writeRaw(${key})`, err);
  }
}
function writeRawAsync(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof Storage.setItemAsync === "function")
      void Storage.setItemAsync(key, value).catch((err) =>
        warnDev(`settings.writeRawAsync(${key})`, err),
      );
    else Storage.setItemSync(key, value);
  } catch (err) {
    warnDev(`settings.writeRawAsync(${key})`, err);
  }
}
function isValidTrackSnapshot(item: unknown): item is Track {
  if (!item || typeof item !== "object") return false;
  const t = item as Record<string, unknown>;
  return (
    typeof t.videoId === "string" &&
    t.videoId.length > 0 &&
    typeof t.title === "string" &&
    Array.isArray(t.artists) &&
    typeof t.artistNames === "string"
  );
}
function serializeQueueWindow(queue: Track[], index: number): string {
  if (queue.length === 0) return JSON.stringify({ queue: [], index: 0 });
  const safeIndex = Math.max(0, Math.min(index, queue.length - 1));
  const halfWindow = Math.floor(MAX_QUEUE_SNAPSHOT_TRACKS / 2);
  let start = Math.max(0, safeIndex - halfWindow);
  start = Math.min(
    start,
    Math.max(0, queue.length - MAX_QUEUE_SNAPSHOT_TRACKS),
  );
  return JSON.stringify({
    queue: queue.slice(start, start + MAX_QUEUE_SNAPSHOT_TRACKS),
    index: safeIndex - start,
  });
}
function parseQueueSnapshot(
  rawQueue: unknown,
  rawIndex: unknown,
): { queue: Track[]; index: number } {
  if (!Array.isArray(rawQueue)) return { queue: [], index: 0 };
  const valid = rawQueue.filter(isValidTrackSnapshot);
  if (valid.length === 0) return { queue: [], index: 0 };
  const parsedIndex = Number(rawIndex);
  const safeIdx = Number.isFinite(parsedIndex) ? parsedIndex : 0;
  return {
    queue: valid,
    index: Math.max(0, Math.min(safeIdx, valid.length - 1)),
  };
}
function removeRaw(key: string): void {
  memoryFallback.delete(key);
  try {
    Storage.removeItemSync(key);
  } catch {}
}
const KEYS = {
  THEME: "pref.theme",
  QUALITY: "pref.quality",
  AUTO_RADIO: "pref.autoRadio",
  CACHE_SONGS: "pref.cacheSongs",
  CACHE_LIMIT_BYTES: "pref.cacheLimitBytes",
  RECENT_SEARCHES: "search.recent",
  LAST_QUEUE_SNAPSHOT: "player.lastQueueSnapshot",
  LAST_QUEUE: "player.lastQueue",
  LAST_INDEX: "player.lastIndex",
  LAST_UPDATE_CHECK_AT: "update.lastCheckAt",
  DISMISSED_UPDATE_VERSION: "update.dismissedVersion",
} as const;
export const settingsStorage = {
  getTheme(): ThemePreference {
    const val = readRaw(KEYS.THEME);
    if (val === "dark" || val === "light" || val === "system") {
      return val;
    }
    return "system";
  },
  setTheme(theme: ThemePreference): void {
    writeRaw(KEYS.THEME, theme);
  },
  getQuality(): StreamQualityPreference {
    const val = readRaw(KEYS.QUALITY);
    if (val === "high" || val === "medium" || val === "saver") {
      return val;
    }
    return "high";
  },
  setQuality(quality: StreamQualityPreference): void {
    writeRaw(KEYS.QUALITY, quality);
  },
  getAutoRadio(): boolean {
    const val = readRaw(KEYS.AUTO_RADIO);
    return val === null ? true : val === "true";
  },
  setAutoRadio(enabled: boolean): void {
    writeRaw(KEYS.AUTO_RADIO, String(enabled));
  },
  getCacheSongs(): boolean {
    const val = readRaw(KEYS.CACHE_SONGS);
    return val === null ? true : val === "true";
  },
  setCacheSongs(enabled: boolean): void {
    writeRaw(KEYS.CACHE_SONGS, String(enabled));
  },
  getCacheLimitBytes(): number {
    const raw = readRaw(KEYS.CACHE_LIMIT_BYTES);
    if (raw === null) return DEFAULT_CACHE_LIMIT_BYTES;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0)
      return DEFAULT_CACHE_LIMIT_BYTES;
    return Math.floor(parsed);
  },
  setCacheLimitBytes(bytes: number): void {
    writeRaw(KEYS.CACHE_LIMIT_BYTES, String(Math.max(0, Math.floor(bytes))));
  },
  getRecentSearches(): string[] {
    try {
      const raw = readRaw(KEYS.RECENT_SEARCHES);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  },
  addRecentSearch(query: string): string[] {
    const cleaned = query.trim();
    if (!cleaned) return this.getRecentSearches();
    const existing = this.getRecentSearches().filter(
      (q) => q.toLowerCase() !== cleaned.toLowerCase(),
    );
    const updated = [cleaned, ...existing].slice(0, 12);
    writeRaw(KEYS.RECENT_SEARCHES, JSON.stringify(updated));
    return updated;
  },
  removeRecentSearch(query: string): string[] {
    const updated = this.getRecentSearches().filter((q) => q !== query);
    writeRaw(KEYS.RECENT_SEARCHES, JSON.stringify(updated));
    return updated;
  },
  clearRecentSearches(): void {
    removeRaw(KEYS.RECENT_SEARCHES);
  },
  getLastQueueSnapshot(): { queue: Track[]; index: number } {
    try {
      const snapshotRaw = readRaw(KEYS.LAST_QUEUE_SNAPSHOT);
      if (snapshotRaw) {
        const parsed = JSON.parse(snapshotRaw) as {
          queue?: unknown;
          index?: unknown;
        };
        return parseQueueSnapshot(parsed?.queue, parsed?.index);
      }
      const raw = readRaw(KEYS.LAST_QUEUE);
      if (!raw) return { queue: [], index: 0 };
      const indexRaw = readRaw(KEYS.LAST_INDEX);
      return parseQueueSnapshot(
        JSON.parse(raw),
        indexRaw !== null ? indexRaw : 0,
      );
    } catch (err) {
      warnDev("settings.getLastQueueSnapshot", err);
      return { queue: [], index: 0 };
    }
  },
  saveLastQueueSnapshot(queue: Track[], index: number): void {
    try {
      if (queuePersistTimer) {
        clearTimeout(queuePersistTimer);
        queuePersistTimer = null;
      }
      pendingQueueRef = null;
      writeRaw(KEYS.LAST_QUEUE_SNAPSHOT, serializeQueueWindow(queue, index));
    } catch (err) {
      warnDev("settings.saveLastQueueSnapshot", err);
    }
  },
  scheduleLastQueueSnapshot(queue: Track[], index: number): void {
    pendingQueueRef = queue;
    pendingQueueIndex = index;
    if (queuePersistTimer) clearTimeout(queuePersistTimer);
    queuePersistTimer = setTimeout(() => {
      queuePersistTimer = null;
      const targetQueue = pendingQueueRef;
      const targetIndex = pendingQueueIndex;
      pendingQueueRef = null;
      if (!targetQueue) return;
      try {
        writeRawAsync(
          KEYS.LAST_QUEUE_SNAPSHOT,
          serializeQueueWindow(targetQueue, targetIndex),
        );
      } catch (err) {
        warnDev("settings.scheduleLastQueueSnapshot", err);
      }
    }, QUEUE_PERSIST_DEBOUNCE_MS);
  },
  getLastUpdateCheckAt(): number {
    const raw = readRaw(KEYS.LAST_UPDATE_CHECK_AT);
    const parsed = raw !== null ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  },
  setLastUpdateCheckAt(timestampMs: number): void {
    writeRaw(KEYS.LAST_UPDATE_CHECK_AT, String(Math.floor(timestampMs)));
  },
  getDismissedUpdateVersion(): string | null {
    return readRaw(KEYS.DISMISSED_UPDATE_VERSION);
  },
  setDismissedUpdateVersion(version: string): void {
    writeRaw(KEYS.DISMISSED_UPDATE_VERSION, version);
  },
};
