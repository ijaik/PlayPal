import Constants from "expo-constants";
import { createAbortError, fetchWithTimeout } from "@/lib/http";
import { isDeviceOffline } from "@/lib/network";
import { GITHUB_REPO_URL } from "@/services/updates/release-utils";
import { fetchYtmLyrics } from "@/services/ytmusic/api";
import type { LyricsResult, Track } from "@/types/music";
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from "./lrc-parser";
const LYRICS_USER_AGENT = `PlayPal/${Constants.expoConfig?.version ?? "1.0.0"} (${GITHUB_REPO_URL})`;
const MAX_LYRICS_CACHE_ENTRIES = 60;
const DURATION_TOLERANCE_SEC = 10;
type LrcLibApiItem = {
  id: number;
  duration?: number;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
};
const LYRICS_CACHE = new Map<string, LyricsResult>();
const INFLIGHT_LYRICS = new Map<string, Promise<LyricsResult>>();
function saveLyricsCache(videoId: string, result: LyricsResult): void {
  if (LYRICS_CACHE.has(videoId)) {
    LYRICS_CACHE.delete(videoId);
  } else if (LYRICS_CACHE.size >= MAX_LYRICS_CACHE_ENTRIES) {
    const oldestKey = LYRICS_CACHE.keys().next().value;
    if (oldestKey) {
      LYRICS_CACHE.delete(oldestKey);
    }
  }
  LYRICS_CACHE.set(videoId, result);
}
async function fetchLrcJson<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T | null> {
  let cleanup = () => {};
  try {
    if (signal?.aborted) throw createAbortError();
    const { response, dispose } = await fetchWithTimeout(url, {
      headers: { "User-Agent": LYRICS_USER_AGENT },
      signal,
    });
    cleanup = dispose;
    if (!response.ok) {
      void response.body?.cancel()?.catch(() => {});
      if (response.status === 404) return null;
      throw new Error(`LRCLIB failed with status ${response.status}`);
    }
    if (response.status === 204) return null;
    const json = (await response.json()) as T;
    if (signal?.aborted) throw createAbortError();
    return json;
  } finally {
    cleanup();
  }
}
function selectBestSearchItem(
  items: LrcLibApiItem[],
  durationSec: number,
): LrcLibApiItem | undefined {
  const synced = items.filter((item) => Boolean(item.syncedLyrics));
  const withinTolerance = (arr: LrcLibApiItem[]) =>
    durationSec > 0
      ? arr.find(
          (item) =>
            typeof item.duration === "number" &&
            Math.abs(item.duration - durationSec) <= DURATION_TOLERANCE_SEC,
        )
      : undefined;
  return (
    withinTolerance(synced) ?? withinTolerance(items) ?? synced[0] ?? items[0]
  );
}
export async function fetchLyricsForTrack(
  track: Track,
  signal?: AbortSignal,
): Promise<LyricsResult> {
  if (signal?.aborted) throw createAbortError();
  const cached = LYRICS_CACHE.get(track.videoId);
  if (cached) {
    LYRICS_CACHE.delete(track.videoId);
    LYRICS_CACHE.set(track.videoId, cached);
    return cached;
  }
  if (!signal) {
    const existing = INFLIGHT_LYRICS.get(track.videoId);
    if (existing) return existing;
  }
  const task = resolveLyricsForTrack(track, signal);
  if (!signal) {
    INFLIGHT_LYRICS.set(track.videoId, task);
    void task.finally(() => {
      if (INFLIGHT_LYRICS.get(track.videoId) === task)
        INFLIGHT_LYRICS.delete(track.videoId);
    });
  }
  return task;
}
async function resolveLyricsForTrack(
  track: Track,
  signal?: AbortSignal,
): Promise<LyricsResult> {
  const cleanTitle = cleanTrackTitleForLyrics(track.title).trim();
  const rawArtist = cleanArtistForLyrics(track.artistNames).trim();
  const cleanArtist = /^unknown artist$/i.test(rawArtist) ? "" : rawArtist;
  const emptyResult: LyricsResult = {
    videoId: track.videoId,
    source: "none",
    synced: false,
    lines: [],
    plainText: "",
  };
  let timedOut = false;
  let searchFailed = false;
  if (cleanTitle && cleanArtist) {
    const exactParams = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (track.durationSec > 0) {
      exactParams.set("duration", String(Math.round(track.durationSec)));
    }
    try {
      const exactData = await fetchLrcJson<LrcLibApiItem>(
        `https://lrclib.net/api/get?${exactParams.toString()}`,
        signal,
      );
      if (exactData) {
        const mapped = mapLrcResponse(track.videoId, exactData);
        if (mapped) {
          saveLyricsCache(track.videoId, mapped);
          return mapped;
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      if (
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError")
      )
        timedOut = true;
      else searchFailed = true;
    }
  }
  if (signal?.aborted) throw createAbortError();
  if (!timedOut && cleanTitle) {
    const query = [cleanTitle, cleanArtist].filter(Boolean).join(" ").trim();
    try {
      const searchItems = query
        ? await fetchLrcJson<LrcLibApiItem[]>(
            `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
            signal,
          )
        : null;
      if (Array.isArray(searchItems) && searchItems.length > 0) {
        const best = selectBestSearchItem(searchItems, track.durationSec);
        if (best) {
          const mapped = mapLrcResponse(track.videoId, best);
          if (mapped) {
            saveLyricsCache(track.videoId, mapped);
            return mapped;
          }
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      searchFailed = true;
    }
  }
  if (signal?.aborted) throw createAbortError();
  const ytmText = await fetchYtmLyrics(track.videoId, signal);
  if (signal?.aborted) throw createAbortError();
  if (ytmText) {
    const result: LyricsResult = {
      videoId: track.videoId,
      source: "ytmusic",
      synced: false,
      lines: [],
      plainText: ytmText,
    };
    saveLyricsCache(track.videoId, result);
    return result;
  }
  if (!timedOut && !searchFailed && !(await isDeviceOffline()))
    saveLyricsCache(track.videoId, emptyResult);
  return emptyResult;
}
function mapLrcResponse(
  videoId: string,
  item: LrcLibApiItem,
): LyricsResult | null {
  if (item.syncedLyrics) {
    const lines = parseLrc(item.syncedLyrics);
    if (lines.length > 0) {
      return {
        videoId,
        source: "lrclib",
        synced: true,
        lines,
        plainText: item.plainLyrics || lines.map((l) => l.text).join("\n"),
      };
    }
  }
  if (item.plainLyrics) {
    return {
      videoId,
      source: "lrclib",
      synced: false,
      lines: [],
      plainText: item.plainLyrics,
    };
  }
  return null;
}
