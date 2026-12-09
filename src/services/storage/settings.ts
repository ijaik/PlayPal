import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import type { StreamQualityPreference, ThemePreference, Track } from '@/types/music';

const memoryFallback = new Map<string, string>();

function readRaw(key: string): string | null {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) ?? null;
  }
  try {
    if (Platform.OS === 'web') {
      return globalThis.localStorage?.getItem(key) ?? null;
    }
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
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    Storage.setItemSync(key, value);
  } catch {
    // Keep in-memory fallback if storage is temporarily unavailable
  }
}

function removeRaw(key: string): void {
  memoryFallback.delete(key);
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    Storage.removeItemSync(key);
  } catch {
    // Best-effort cleanup
  }
}

const KEYS = {
  THEME: 'pref.theme',
  QUALITY: 'pref.quality',
  AUTO_RADIO: 'pref.autoRadio',
  DYNAMIC_GLOW: 'pref.dynamicGlow',
  RECENT_SEARCHES: 'search.recent',
  LAST_QUEUE: 'player.lastQueue',
  LAST_INDEX: 'player.lastIndex',
} as const;

export const settingsStorage = {
  getTheme(): ThemePreference {
    const val = readRaw(KEYS.THEME);
    if (val === 'dark' || val === 'amoled' || val === 'light' || val === 'system') {
      return val;
    }
    return 'dark';
  },
  setTheme(theme: ThemePreference): void {
    writeRaw(KEYS.THEME, theme);
  },

  getQuality(): StreamQualityPreference {
    const val = readRaw(KEYS.QUALITY);
    if (val === 'high' || val === 'medium' || val === 'saver') {
      return val;
    }
    return 'high';
  },
  setQuality(quality: StreamQualityPreference): void {
    writeRaw(KEYS.QUALITY, quality);
  },

  getAutoRadio(): boolean {
    const val = readRaw(KEYS.AUTO_RADIO);
    return val === null ? true : val === 'true';
  },
  setAutoRadio(enabled: boolean): void {
    writeRaw(KEYS.AUTO_RADIO, String(enabled));
  },

  getDynamicGlow(): boolean {
    const val = readRaw(KEYS.DYNAMIC_GLOW);
    return val === null ? true : val === 'true';
  },
  setDynamicGlow(enabled: boolean): void {
    writeRaw(KEYS.DYNAMIC_GLOW, String(enabled));
  },

  getRecentSearches(): string[] {
    try {
      const raw = readRaw(KEYS.RECENT_SEARCHES);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },
  addRecentSearch(query: string): string[] {
    const cleaned = query.trim();
    if (!cleaned) return this.getRecentSearches();
    const existing = this.getRecentSearches().filter(
      (q) => q.toLowerCase() !== cleaned.toLowerCase()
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
      return { queue: parsed as Track[], index: Math.max(0, Math.min(safeIdx, parsed.length - 1)) };
    } catch {
      return { queue: [], index: 0 };
    }
  },
  saveLastQueueSnapshot(queue: Track[], index: number): void {
    try {
      const trimmed = queue.slice(0, 50);
      writeRaw(KEYS.LAST_QUEUE, JSON.stringify(trimmed));
      writeRaw(KEYS.LAST_INDEX, String(index));
    } catch {
      // ignore snapshot failure
    }
  },
};
