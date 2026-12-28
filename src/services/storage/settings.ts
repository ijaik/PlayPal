import Storage from "expo-sqlite/kv-store";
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
let lastSavedQueueRef: Track[] | null = null;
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
  } catch {}
}
function writeRawAsync(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof Storage.setItemAsync === "function")
      void Storage.setItemAsync(key, value).catch(() => {});
    else Storage.setItemSync(key, value);
  } catch {}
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
function buildQueueWindow(
  queue: Track[],
  index: number,
): {
  serialized: string;
  relativeIndex: number;
} {
  if (queue.length === 0) return { serialized: "[]", relativeIndex: 0 };
  const safeIndex = Math.max(0, Math.min(index, queue.length - 1));
  const halfWindow = Math.floor(MAX_QUEUE_SNAPSHOT_TRACKS / 2);
  let start = Math.max(0, safeIndex - halfWindow);
  start = Math.min(
    start,
    Math.max(0, queue.length - MAX_QUEUE_SNAPSHOT_TRACKS),
  );
  const windowed = queue.slice(start, start + MAX_QUEUE_SNAPSHOT_TRACKS);
  return {
    serialized: JSON.stringify(windowed),
    relativeIndex: safeIndex - start,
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
      const raw = readRaw(KEYS.LAST_QUEUE);
      const indexRaw = readRaw(KEYS.LAST_INDEX);
      const index = indexRaw !== null ? Number(indexRaw) : 0;
      if (!raw) return { queue: [], index: 0 };
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return { queue: [], index: 0 };
      const valid = parsed.filter(isValidTrackSnapshot);
      if (valid.length === 0) return { queue: [], index: 0 };
      const safeIdx = Number.isFinite(index) ? index : 0;
      return {
        queue: valid,
        index: Math.max(0, Math.min(safeIdx, valid.length - 1)),
      };
    } catch {
      return { queue: [], index: 0 };
    }
  },
  saveLastQueueSnapshot(queue: Track[], index: number): void {
    try {
      if (queuePersistTimer) {
        clearTimeout(queuePersistTimer);
        queuePersistTimer = null;
      }
      const { serialized, relativeIndex } = buildQueueWindow(queue, index);
      writeRaw(KEYS.LAST_QUEUE, serialized);
      writeRaw(KEYS.LAST_INDEX, String(relativeIndex));
      lastSavedQueueRef = queue;
    } catch {}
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
        if (
          targetQueue === lastSavedQueueRef &&
          targetQueue.length > 0 &&
          targetQueue.length <= MAX_QUEUE_SNAPSHOT_TRACKS
        ) {
          const safeIndex = Math.max(
            0,
            Math.min(targetIndex, targetQueue.length - 1),
          );
          writeRawAsync(KEYS.LAST_INDEX, String(safeIndex));
          return;
        }
        const { serialized, relativeIndex } = buildQueueWindow(
          targetQueue,
          targetIndex,
        );
        writeRawAsync(KEYS.LAST_QUEUE, serialized);
        writeRawAsync(KEYS.LAST_INDEX, String(relativeIndex));
        lastSavedQueueRef = targetQueue;
      } catch {}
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
