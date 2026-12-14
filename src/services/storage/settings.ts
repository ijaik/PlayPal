import Storage from "expo-sqlite/kv-store";
import type {
  StreamQualityPreference,
  ThemePreference,
  Track,
} from "@/types/music";
const memoryFallback = new Map<string, string>();
function readRaw(key: string): string | null {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) ?? null;
  }
  try {
    const val = Storage.getItemSync(key);
    if (val !== null) {
      memoryFallback.set(key, val);
    }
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
      const safeIdx = Number.isFinite(index) ? index : 0;
      return {
        queue: parsed as Track[],
        index: Math.max(0, Math.min(safeIdx, parsed.length - 1)),
      };
    } catch {
      return { queue: [], index: 0 };
    }
  },
  saveLastQueueSnapshot(queue: Track[], index: number): void {
    try {
      const trimmed = queue.slice(0, 50);
      writeRaw(KEYS.LAST_QUEUE, JSON.stringify(trimmed));
      writeRaw(KEYS.LAST_INDEX, String(index));
    } catch {}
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
