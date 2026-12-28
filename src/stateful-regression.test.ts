import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import * as memFs from "@/test-utils/memory-fs";
import * as memSqlite from "@/test-utils/memory-sqlite";
import type { Track } from "@/types/music";
type Listener = (payload: any) => void;
class FakePlayer {
  status: Record<string, unknown> = {
    playing: false,
    isBuffering: false,
    currentTime: 0,
    duration: 180,
    isLoaded: true,
    playbackState: "ready",
    didJustFinish: false,
  };
  listeners = new Map<string, Set<Listener>>();
  replaceCalls: unknown[] = [];
  playCalls = 0;
  pauseCalls = 0;
  seekCalls: number[] = [];
  blockNextPlay = false;
  loop = false;
  playbackRate = 1;
  get currentStatus() {
    return this.status;
  }
  replace(source: unknown) {
    this.replaceCalls.push(source);
    this.status = {
      ...this.status,
      playing: false,
      currentTime: 0,
      playbackState: source ? "ready" : "idle",
      didJustFinish: false,
      isLoaded: Boolean(source),
      error: null,
      isBuffering: false,
    };
  }
  replaceUri(): string {
    const last = this.replaceCalls.at(-1) as { uri?: string } | null;
    return last?.uri ?? "";
  }
  addListener(event: string, cb: Listener) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(cb);
    return { remove: () => set?.delete(cb) };
  }
  emitStatus(patch: Record<string, unknown> = {}) {
    this.status = { ...this.status, ...patch };
    for (const cb of this.listeners.get("playbackStatusUpdate") ?? []) {
      cb(this.status);
    }
  }
  play() {
    this.playCalls += 1;
    if (this.blockNextPlay) {
      this.blockNextPlay = false;
      return;
    }
    this.emitStatus({ playing: true });
  }
  pause() {
    this.pauseCalls += 1;
    this.status = { ...this.status, playing: false };
  }
  async seekTo(seconds: number) {
    this.seekCalls.push(seconds);
    this.status = { ...this.status, currentTime: seconds };
  }
  setPlaybackRate(rate: number) {
    this.playbackRate = rate;
  }
  setActiveForLockScreen() {}
  updateLockScreenMetadata() {}
  updateLockScreenOptions() {}
  clearLockScreenControls() {}
  remove() {}
  release() {}
}
let player = new FakePlayer();
const kv = new Map<string, string>();
const httpCalls: { url: string; options?: Record<string, unknown> }[] = [];
const ytmCalls: { videoId: string; signal?: AbortSignal }[] = [];
const extractCalls: string[] = [];
let resetExtractorCalls = 0;
let resetExtractorImpl: () => Promise<void> = async () => {};
const expoFetchCalls: { url: string; options?: Record<string, unknown> }[] = [];
let httpFetchImpl: (
  url: string,
  options?: Record<string, unknown>,
) => Promise<{ response: Response; dispose: () => void }> = async () => ({
  response: new Response("{}", { status: 404 }),
  dispose: () => {},
});
let ytmLyricsImpl: (
  videoId: string,
  signal?: AbortSignal,
) => Promise<string | null> = async () => null;
let fetchRadioImpl: (videoId: string) => Promise<Track[]> = async () => [];
const fetchRadioCalls: string[] = [];
let extractImpl: (videoId: string) => Promise<
  {
    url: string;
    mimeType: string;
    bitrate: number;
    itag: number;
    contentLength: number | null;
    isAudioOnly: boolean;
    isOriginalTrack: boolean;
    deliveryMethod: "PROGRESSIVE_HTTP" | "HLS";
  }[]
> = async () => [];
let expoFetchImpl: (
  url: string,
  options?: Record<string, unknown>,
) => Promise<unknown> = async () => {
  throw new Error("fetch not configured");
};
const audioModeCalls: Record<string, unknown>[] = [];
let audioModeImpl: (opts: Record<string, unknown>) => Promise<void> = async (
  opts,
) => {
  audioModeCalls.push(opts);
};
const libraryState = {
  quality: "high" as "high" | "medium" | "saver",
  autoRadio: true,
  isLiked: (_videoId: string) => false,
  logHistory: async (_track: Track) => {},
  toggleLike: async (_track: Track) => true,
};
mock.module("expo-file-system", () => memFs);
mock.module("expo-sqlite", () => memSqlite);
mock.module("expo-sqlite/kv-store", () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, value: string) => {
      kv.set(key, value);
    },
    setItemAsync: async (key: string, value: string) => {
      kv.set(key, value);
    },
    removeItemSync: (key: string) => {
      kv.delete(key);
    },
  },
}));
mock.module("expo-audio", () => ({
  createAudioPlayer: () => player,
  requestNotificationPermissionsAsync: async () => {},
  setAudioModeAsync: (opts: Record<string, unknown>) => audioModeImpl(opts),
}));
mock.module("expo/fetch", () => ({
  fetch: (url: string, options?: Record<string, unknown>) => {
    expoFetchCalls.push({ url, options });
    return expoFetchImpl(url, options);
  },
}));
mock.module("expo-constants", () => ({
  default: { expoConfig: { version: "1.0.0" } },
}));
mock.module("expo-linking", () => ({
  openURL: async () => true,
}));
mock.module("expo-network", () => ({
  getNetworkStateAsync: async () => ({
    isConnected: true,
    isInternetReachable: true,
  }),
  addNetworkStateListener: () => ({ remove: () => {} }),
}));
mock.module("@/lib/query-client", () => ({
  libraryKeys: {
    liked: ["library", "liked"] as const,
    downloads: ["library", "downloads"] as const,
    cached: ["library", "cached"] as const,
    cachedCount: ["library", "cached", "count"] as const,
    cachedUsage: ["library", "cached", "usage"] as const,
    history: ["library", "history"] as const,
    historyCount: ["library", "history", "count"] as const,
  },
  queryClient: { invalidateQueries: async () => {} },
}));
const {
  createAbortError: realCreateAbortError,
  createTimeoutError: realCreateTimeoutError,
  fetchWithTimeout: realFetchWithTimeout,
} = await import("@/lib/http");
mock.module("@/lib/http", () => ({
  createAbortError: realCreateAbortError,
  createTimeoutError: realCreateTimeoutError,
  fetchWithTimeout: (url: string, options?: Record<string, unknown>) => {
    httpCalls.push({ url, options });
    return httpFetchImpl(url, options);
  },
}));
const realApi = await import("@/services/ytmusic/api");
mock.module("@/services/ytmusic/api", () => ({
  ...realApi,
  fetchYtmLyrics: (videoId: string, signal?: AbortSignal) => {
    ytmCalls.push({ videoId, signal });
    return ytmLyricsImpl(videoId, signal);
  },
  fetchUpNextRadio: (videoId: string) => {
    fetchRadioCalls.push(videoId);
    return fetchRadioImpl(videoId);
  },
}));
mock.module("@modules/newpipe-extractor", () => ({
  extractAudioStreams: (videoId: string) => {
    extractCalls.push(videoId);
    return extractImpl(videoId);
  },
  resetExtractor: async () => {
    resetExtractorCalls += 1;
    await resetExtractorImpl();
  },
}));
mock.module("@/stores/use-library-store", () => ({
  useLibraryStore: { getState: () => libraryState },
}));
const { pruneDirectoryByMaxFiles } =
  await import("@/services/storage/file-utils");
const cacheJobs = await import("@/services/storage/cache-jobs");
const db = await import("@/services/storage/database");
const audioCache = await import("@/services/storage/audio-cache");
const downloads = await import("@/services/storage/downloads");
const streamResolver = await import("@/services/ytmusic/stream-resolver");
const { playbackController } =
  await import("@/services/audio/playback-controller");
const { usePlayerStore } = await import("@/stores/use-player-store");
const { useUiStore } = await import("@/stores/use-ui-store");
const { settingsStorage } = await import("@/services/storage/settings");
const { getErrorCode, toUserPlaybackError } = await import("@/lib/network");
const { PlayPalInnertubeCache } = await import("@/services/ytmusic/cache");
const { fetchLyricsForTrack } = await import("@/services/lyrics/lrclib");
const { checkAndPromptForUpdate } =
  await import("@/services/updates/check-update");
function makeTrack(videoId: string): Track {
  return {
    videoId,
    title: `Song ${videoId}`,
    artists: [{ id: "UC1", name: "Artist" }],
    artistNames: "Artist",
    durationSec: 180,
    durationText: "3:00",
    artworkUrl: "https://lh3.googleusercontent.com/art=w544-h544",
    artworkThumbUrl: "https://lh3.googleusercontent.com/art=w180-h180",
  };
}
function jsonResponse(
  data: unknown,
  status = 200,
): { response: Response; dispose: () => void } {
  return {
    response: new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json" },
    }),
    dispose: () => {},
  };
}
function makeFormat(
  videoId: string,
  itag = 140,
  url = `https://rr1.googlevideo.com/videoplayback?expire=2000000000&itag=${itag}&id=${videoId}`,
) {
  return {
    url,
    mimeType: "audio/mp4",
    bitrate: 128000,
    itag,
    contentLength: 8,
    isAudioOnly: true,
    isOriginalTrack: true,
    deliveryMethod: "PROGRESSIVE_HTTP" as const,
  };
}
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function resetController() {
  const c = playbackController as unknown as Record<string, any>;
  delete (globalThis as Record<symbol, unknown>)[
    Symbol.for("playpal.activeAudioPlayer")
  ];
  c.player = null;
  c.subscriptions = [];
  c.preResolvedStreams = new Map();
  c.confirmedLocalIds = new Set();
  c.preResolvedQuality = "high";
  c.lockScreenBound = false;
  c.lastBoundLiked = null;
  c.audioModeConfigured = false;
  c.audioModeChain = Promise.resolve();
  c.notificationRequested = false;
  c.playEpoch = 0;
  c.bufferEpoch = 0;
  c.sourceEpoch = 0;
  c.pendingPlayEpoch = 0;
  c.callbacks = null;
  c.activeTrack = null;
  c.activeTrackLiked = false;
  c.activeQuality = "high";
  c.activeRepeatMode = "off";
  c.activePlaybackRate = 1;
  c.activeIsOffline = false;
  c.activeClientUsed = null;
  c.activeStreamLabel = "";
  c.failedClients = new Set();
  c.excludedMimePrefixes = new Set();
  c.cacheAttempts = 0;
  c.cacheRequestedEpoch = 0;
  c.handledFinishForEpoch = false;
}
async function seedAudioCache(track: Track, bytes = 2048): Promise<string> {
  await db.upsertTrack(track);
  const relPath = `audio-cache/${track.videoId}.m4a`;
  memFs.memSeedFile(`file:///document/${relPath}`, bytes);
  await db.upsertAudioCacheEntry({
    videoId: track.videoId,
    relPath,
    mimeType: "audio/mp4",
    sizeBytes: bytes,
    cachedAt: 1,
    lastPlayedAt: 1,
  });
  return `file:///document/${relPath}`;
}
async function seedOfflineDownload(
  track: Track,
  bytes = 2048,
): Promise<string> {
  await db.upsertTrack(track);
  const uri = `file:///document/downloads/${track.videoId}.m4a`;
  memFs.memSeedFile(uri, bytes);
  await db.saveDownloadRecord({
    videoId: track.videoId,
    localUri: uri,
    mimeType: "audio/mp4",
    sizeBytes: bytes,
    status: "completed",
    progress: 1,
    downloadedAt: Date.now(),
  });
  return uri;
}
function resetSharedState() {
  memFs.memReset();
  memSqlite.memSqliteReset();
  kv.clear();
  useUiStore.setState({ dialog: null, toast: null });
  httpCalls.length = 0;
  ytmCalls.length = 0;
  extractCalls.length = 0;
  resetExtractorCalls = 0;
  resetExtractorImpl = async () => {};
  expoFetchCalls.length = 0;
  fetchRadioCalls.length = 0;
  audioModeCalls.length = 0;
  httpFetchImpl = async () => jsonResponse({}, 404);
  ytmLyricsImpl = async () => null;
  fetchRadioImpl = async () => [];
  extractImpl = async () => [];
  expoFetchImpl = async () => {
    throw new Error("fetch not configured");
  };
  audioModeImpl = async (opts) => {
    audioModeCalls.push(opts);
  };
  libraryState.autoRadio = true;
  libraryState.quality = "high";
  settingsStorage.saveLastQueueSnapshot([], 0);
  settingsStorage.setLastUpdateCheckAt(0);
  settingsStorage.setCacheSongs(false);
  downloads.setActiveStreamUriProvider(() => null);
  streamResolver.clearResolvedStreamCache();
  player = new FakePlayer();
  resetController();
}
beforeEach(() => {
  resetSharedState();
});
afterEach(() => {
  const c = playbackController as unknown as Record<string, any>;
  for (const method of [
    "setCallbacks",
    "playTrack",
    "pause",
    "play",
    "hasLoadedTrack",
    "seekTo",
    "setRepeatMode",
    "setPlaybackRate",
    "syncUpcomingSlots",
    "updateTrackLiked",
  ]) {
    delete c[method];
  }
  resetSharedState();
});
describe("Queue snapshot persistence", () => {
  test("centers the 50-track window around index >= 50 and stores relative index", () => {
    const queue = Array.from({ length: 100 }, (_, i) => makeTrack(`v${i}`));
    settingsStorage.saveLastQueueSnapshot(queue, 60);
    const snapshot = settingsStorage.getLastQueueSnapshot();
    expect(snapshot.queue).toHaveLength(50);
    expect(snapshot.queue[0].videoId).toBe("v35");
    expect(snapshot.queue[49].videoId).toBe("v84");
    expect(snapshot.index).toBe(25);
    expect(snapshot.queue[snapshot.index].videoId).toBe("v60");
  });
  test("clamps the window at the queue end and keeps the active track aligned", () => {
    const queue = Array.from({ length: 100 }, (_, i) => makeTrack(`v${i}`));
    settingsStorage.saveLastQueueSnapshot(queue, 99);
    const snapshot = settingsStorage.getLastQueueSnapshot();
    expect(snapshot.queue).toHaveLength(50);
    expect(snapshot.queue[0].videoId).toBe("v50");
    expect(snapshot.queue[49].videoId).toBe("v99");
    expect(snapshot.index).toBe(49);
    expect(snapshot.queue[snapshot.index].videoId).toBe("v99");
  });
  test("clamps the window at the queue start and handles empty queues", () => {
    const queue = Array.from({ length: 80 }, (_, i) => makeTrack(`v${i}`));
    settingsStorage.saveLastQueueSnapshot(queue, 5);
    const snapshot = settingsStorage.getLastQueueSnapshot();
    expect(snapshot.queue).toHaveLength(50);
    expect(snapshot.queue[0].videoId).toBe("v0");
    expect(snapshot.index).toBe(5);
    expect(snapshot.queue[snapshot.index].videoId).toBe("v5");
    settingsStorage.saveLastQueueSnapshot([], 12);
    expect(settingsStorage.getLastQueueSnapshot()).toEqual({
      queue: [],
      index: 0,
    });
  });
});
describe("LRCLIB lyrics resolution", () => {
  test("propagates an already-aborted signal without making requests", async () => {
    const controller = new AbortController();
    controller.abort();
    expect(
      fetchLyricsForTrack(makeTrack("abort-pre"), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(httpCalls).toHaveLength(0);
    expect(ytmCalls).toHaveLength(0);
  });
  test("passes the external AbortSignal to requests and propagates abort errors", async () => {
    const controller = new AbortController();
    httpFetchImpl = (_url, options) =>
      new Promise((_resolve, reject) => {
        const signal = options?.signal as AbortSignal | undefined;
        signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    const promise = fetchLyricsForTrack(
      makeTrack("abort-mid"),
      controller.signal,
    );
    await Promise.resolve();
    expect(httpCalls).toHaveLength(1);
    expect(httpCalls[0].options?.signal).toBe(controller.signal);
    controller.abort();
    expect(promise).rejects.toMatchObject({ name: "AbortError" });
  });
  test("returns exact LRCLIB lyrics with artist and duration parameters", async () => {
    httpFetchImpl = async () =>
      jsonResponse({
        id: 1,
        syncedLyrics: "[00:01.00] Exact line",
        plainLyrics: "Exact line",
      });
    const result = await fetchLyricsForTrack(makeTrack("exact-1"));
    expect(result.source).toBe("lrclib");
    expect(result.synced).toBe(true);
    expect(result.lines[0].text).toBe("Exact line");
    expect(httpCalls).toHaveLength(1);
    expect(httpCalls[0].url).toContain("/api/get?");
    expect(httpCalls[0].url).toContain("artist_name=Artist");
    expect(httpCalls[0].url).toContain("duration=180");
    expect(ytmCalls).toHaveLength(0);
  });
  test("omits Unknown Artist and searches by title only", async () => {
    httpFetchImpl = async () => jsonResponse([], 200);
    ytmLyricsImpl = async () => "YT plain lyrics";
    const result = await fetchLyricsForTrack({
      ...makeTrack("unknown-artist-1"),
      artists: [{ name: "Unknown Artist" }],
      artistNames: "Unknown Artist",
    });
    expect(httpCalls).toHaveLength(1);
    expect(httpCalls[0].url).toContain("/api/search?");
    const query = decodeURIComponent(httpCalls[0].url.split("q=")[1] ?? "");
    expect(query).toContain("Song unknown-artist-1");
    expect(query.toLowerCase()).not.toContain("unknown artist");
    expect(ytmCalls).toHaveLength(1);
    expect(result.source).toBe("ytmusic");
    expect(result.plainText).toBe("YT plain lyrics");
  });
  test("prefers synced search result within 10s of track duration", async () => {
    const track = { ...makeTrack("duration-1"), title: "Kesariya" };
    httpFetchImpl = async (url) => {
      if (url.includes("/api/get?")) {
        return jsonResponse({}, 404);
      }
      return jsonResponse([
        { id: 10, duration: 400, syncedLyrics: "[00:01.00] Far off match" },
        { id: 11, duration: 185, syncedLyrics: "[00:02.00] Close match" },
      ]);
    };
    const result = await fetchLyricsForTrack(track);
    expect(result.synced).toBe(true);
    expect(result.lines[0].text).toBe("Close match");
    expect(httpCalls).toHaveLength(2);
    expect(httpCalls[0].url).toContain("/api/get?");
    expect(httpCalls[1].url).toContain("/api/search?");
  });
});
describe("Update checks", () => {
  test("reports an update through fetchWithTimeout and prompts the user", async () => {
    httpFetchImpl = async () =>
      jsonResponse({
        tag_name: "v1.2.0",
        draft: false,
        prerelease: false,
        body: "- Fixed playback",
        html_url: "https://github.com/ijaik/PlayPal/releases/tag/v1.2.0",
        assets: [
          {
            name: "PlayPal-arm64-v8a.apk",
            browser_download_url:
              "https://github.com/ijaik/PlayPal/releases/download/v1.2.0/PlayPal-arm64-v8a.apk",
          },
        ],
      });
    const outcome = await checkAndPromptForUpdate({ force: true });
    expect(outcome.status).toBe("update-available");
    if (outcome.status === "update-available") {
      expect(outcome.version).toBe("1.2.0");
      expect(outcome.url).toBe("https://ijaik.github.io/PlayPal/#download");
    }
    expect(httpCalls).toHaveLength(1);
    expect(httpCalls[0].url).toContain("api.github.com");
    expect(httpCalls[0].options?.timeoutMs).toBe(8000);
    expect(useUiStore.getState().dialog?.title).toContain("v1.2.0");
    expect(settingsStorage.getLastUpdateCheckAt()).toBeGreaterThan(0);
  });
  test("maps request timeouts to a user-facing error outcome", async () => {
    httpFetchImpl = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };
    const outcome = await checkAndPromptForUpdate({ force: true });
    expect(outcome).toEqual({
      status: "error",
      message: "Timed out connecting to GitHub.",
    });
    expect(useUiStore.getState().toast?.tone).toBe("error");
    expect(useUiStore.getState().toast?.message).toBe(
      "Timed out connecting to GitHub.",
    );
  });
  test("skips automatic checks during the cooldown window", async () => {
    settingsStorage.setLastUpdateCheckAt(Date.now());
    const outcome = await checkAndPromptForUpdate();
    expect(outcome.status).toBe("skipped");
    expect(httpCalls).toHaveLength(0);
  });
});
describe("PlayPalInnertubeCache", () => {
  test("recreates its cache directory after clearAllCaches deletes it", async () => {
    const cache = new PlayPalInnertubeCache("playpal-innertube-test");
    const dir = new memFs.Directory(
      memFs.Paths.cache,
      "playpal-innertube-test",
    );
    await cache.set("first", new Uint8Array([1, 2, 3]).buffer);
    expect(dir.exists).toBe(true);
    const first = await cache.get("first");
    expect(first ? Array.from(new Uint8Array(first)) : []).toEqual([1, 2, 3]);
    dir.delete();
    expect(dir.exists).toBe(false);
    await cache.set("second", new Uint8Array([4, 5]).buffer);
    expect(dir.exists).toBe(true);
    const second = await cache.get("second");
    expect(second ? Array.from(new Uint8Array(second)) : []).toEqual([4, 5]);
    expect(await cache.get("missing")).toBeUndefined();
  });
});
describe("Audio stream resolver precedence", () => {
  test("prefers offline downloads over cached streams", async () => {
    const track = makeTrack("offline-priority");
    await seedOfflineDownload(track);
    await seedAudioCache(track);
    const resolved = await streamResolver.resolveAudioStream(
      track.videoId,
      "high",
    );
    expect(resolved).toMatchObject({
      clientUsed: "OFFLINE",
      isOffline: true,
      url: "file:///document/downloads/offline-priority.m4a",
    });
    expect(extractCalls).toEqual([]);
  });
  test("uses the persistent audio cache when no offline download exists", async () => {
    const track = makeTrack("cache-priority");
    const uri = await seedAudioCache(track);
    const resolved = await streamResolver.resolveAudioStream(
      track.videoId,
      "high",
    );
    expect(resolved.clientUsed).toBe("CACHE");
    expect(resolved.url).toBe(uri);
    expect(extractCalls).toEqual([]);
  });
  test("resolves NewPipe formats, caches them, and clears the resolved cache", async () => {
    extractImpl = async (videoId) => [makeFormat(videoId)];
    const first = await streamResolver.resolveAudioStream("fresh-1", "high");
    expect(first.clientUsed).toBe("NEWPIPE-140");
    expect(first.isOffline).toBe(false);
    const second = await streamResolver.resolveAudioStream("fresh-1", "high");
    expect(second.url).toBe(first.url);
    expect(extractCalls).toEqual(["fresh-1"]);
    streamResolver.clearResolvedStreamCache();
    await streamResolver.resolveAudioStream("fresh-1", "high");
    expect(extractCalls).toEqual(["fresh-1", "fresh-1"]);
  });
});
describe("PlayPal SQLite state helpers", () => {
  test("toggleTrackLike atomically toggles likes and liked_at", async () => {
    const track = makeTrack("like-1");
    expect((await db.getLikedIds()).has(track.videoId)).toBe(false);
    expect(await db.toggleTrackLike(track)).toBe(true);
    expect((await db.getLikedIds()).has(track.videoId)).toBe(true);
    expect(await db.toggleTrackLike(track)).toBe(false);
    expect((await db.getLikedIds()).has(track.videoId)).toBe(false);
  });
  test("concurrent toggleTrackLike calls resolve without lost updates", async () => {
    const track = makeTrack("like-race");
    const results = await Promise.all([
      db.toggleTrackLike(track),
      db.toggleTrackLike(track),
    ]);
    expect(results.filter(Boolean).length).toBe(1);
    expect((await db.getLikedIds()).has(track.videoId)).toBe(false);
  });
  test("prunes invalid cached tracks only when pruneInvalidAudioCache runs", async () => {
    const valid = makeTrack("cache-valid");
    const missing = makeTrack("cache-missing");
    await seedAudioCache(valid);
    await db.upsertTrack(missing);
    await db.upsertAudioCacheEntry({
      videoId: missing.videoId,
      relPath: `audio-cache/${missing.videoId}.m4a`,
      mimeType: "audio/mp4",
      sizeBytes: 2048,
      cachedAt: 1,
      lastPlayedAt: 3,
    });
    const beforePrune = await db.getCachedTracksPage(100, 0);
    expect(beforePrune.map((t) => t.videoId)).toContain(valid.videoId);
    expect(beforePrune.map((t) => t.videoId)).toContain(missing.videoId);
    expect(await db.getCachedTracksCount()).toBeGreaterThanOrEqual(2);
    await db.pruneInvalidAudioCache();
    const page = await db.getCachedTracksPage(100, 0);
    expect(page.map((t) => t.videoId)).toContain(valid.videoId);
    expect(page.map((t) => t.videoId)).not.toContain(missing.videoId);
    expect(await db.getAudioCacheEntry(missing.videoId)).toBeNull();
    memFs.memDelete(`file:///document/audio-cache/${valid.videoId}.m4a`);
    expect(
      (await db.getCachedTracksPage(100, 0)).map((t) => t.videoId),
    ).toContain(valid.videoId);
    await db.pruneInvalidAudioCache();
    const afterDelete = await db.getCachedTracksPage(100, 0);
    expect(afterDelete.map((t) => t.videoId)).not.toContain(valid.videoId);
    expect(await db.getAudioCacheEntry(valid.videoId)).toBeNull();
  });
  test("cleans crash-orphaned downloads and missing completed files", async () => {
    const stale = makeTrack("dl-stale");
    const ok = makeTrack("dl-ok");
    const missing = makeTrack("dl-missing");
    for (const t of [stale, ok, missing]) await db.upsertTrack(t);
    const staleUri = "file:///document/downloads/dl-stale.m4a";
    const okUri = "file:///document/downloads/dl-ok.m4a";
    const missingUri = "file:///document/downloads/dl-missing.m4a";
    memFs.memSeedFile(staleUri, 4096);
    memFs.memSeedFile(okUri, 4096);
    await db.saveDownloadRecord({
      videoId: stale.videoId,
      localUri: staleUri,
      mimeType: "audio/mp4",
      sizeBytes: 0,
      status: "downloading",
      progress: 0.5,
      downloadedAt: 1,
    });
    await db.saveDownloadRecord({
      videoId: ok.videoId,
      localUri: okUri,
      mimeType: "audio/mp4",
      sizeBytes: 4096,
      status: "completed",
      progress: 1,
      downloadedAt: 2,
    });
    await db.saveDownloadRecord({
      videoId: missing.videoId,
      localUri: missingUri,
      mimeType: "audio/mp4",
      sizeBytes: 4096,
      status: "completed",
      progress: 1,
      downloadedAt: 3,
    });
    await db.cleanupStaleDownloads();
    expect(memFs.memExists(staleUri)).toBe(false);
    const downloaded = await db.getDownloadedTracks();
    expect(downloaded.map((d) => d.videoId)).toContain(ok.videoId);
    expect(downloaded.map((d) => d.videoId)).not.toContain(stale.videoId);
    expect(downloaded.map((d) => d.videoId)).not.toContain(missing.videoId);
    const okRow = downloaded.find((d) => d.videoId === ok.videoId);
    expect(okRow?.download).toEqual({
      videoId: ok.videoId,
      localUri: okUri,
      sizeBytes: 4096,
      downloadedAt: 2,
    });
    expect(await db.getLocalDownloadUri(missing.videoId)).toBeNull();
    expect(await db.getLocalDownloadUri(ok.videoId)).toBe(okUri);
    memFs.memDelete(okUri);
    expect(await db.getLocalDownloadUri(ok.videoId)).toBeNull();
  });
  test("computes local playlist artwork from the first track", async () => {
    const track = makeTrack("playlist-track");
    const playlistId = await db.createLocalPlaylist("List");
    await db.addTrackToLocalPlaylist(playlistId, track);
    const playlist = (await db.getLocalPlaylists()).find(
      (p) => p.id === playlistId,
    );
    expect(playlist?.artworkUrl).toBe(track.artworkUrl);
    expect(playlist?.trackCount).toBe(1);
    expect(Object.keys(playlist ?? {}).sort()).toEqual(
      ["artworkUrl", "id", "name", "trackCount"].sort(),
    );
  });
});
describe("Download and cache storage lifecycle", () => {
  test("sweeps stale download .part files and stale rows while preserving fresh active writes", async () => {
    memFs.memSeedFile("file:///document/audio-cache/stale.part", 40);
    memFs.memSeedFile("file:///document/downloads/stale.part", 40);
    memFs.memSeedFile("file:///document/downloads/keep.m4a", 40);
    const track = makeTrack("sweep-stale");
    const freshTrack = makeTrack("sweep-fresh");
    await db.upsertTrack(track);
    await db.upsertTrack(freshTrack);
    memFs.memSeedFile("file:///document/downloads/sweep-stale.m4a", 40);
    memFs.memSeedFile("file:///document/downloads/sweep-fresh.m4a", 40);
    await db.saveDownloadRecord({
      videoId: track.videoId,
      localUri: "file:///document/downloads/sweep-stale.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 0,
      status: "downloading",
      progress: 0.2,
      downloadedAt: 1,
    });
    const cutoff = Date.now() + 1_000;
    await db.saveDownloadRecord({
      videoId: freshTrack.videoId,
      localUri: "file:///document/downloads/sweep-fresh.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 0,
      status: "downloading",
      progress: 0.5,
      downloadedAt: cutoff + 5_000,
    });
    await downloads.sweepIncompleteFiles(cutoff);
    expect(memFs.memExists("file:///document/audio-cache/stale.part")).toBe(
      false,
    );
    expect(memFs.memExists("file:///document/downloads/stale.part")).toBe(
      false,
    );
    expect(memFs.memExists("file:///document/downloads/keep.m4a")).toBe(true);
    expect(memFs.memExists("file:///document/downloads/sweep-stale.m4a")).toBe(
      false,
    );
    expect(memFs.memExists("file:///document/downloads/sweep-fresh.m4a")).toBe(
      true,
    );
    expect(await db.getLocalDownloadUri(track.videoId)).toBeNull();
    memFs.memSeedFile("file:///document/downloads/active.part", 40);
    await downloads.sweepIncompleteFiles(Date.now() - 1_000);
    expect(memFs.memExists("file:///document/downloads/active.part")).toBe(
      true,
    );
  });
  test("clearAllCaches wipes audio, stream, and innertube cache state", async () => {
    const track = makeTrack("clear-cache");
    await seedAudioCache(track);
    memFs.memSeedFile("file:///cache/stream-cache/a.m4a", 10);
    memFs.memSeedFile("file:///cache/playpal-innertube/b", 10);
    extractImpl = async (videoId) => [makeFormat(videoId)];
    await streamResolver.resolveAudioStream("fresh-clear", "high");
    expect(extractCalls).toEqual(["fresh-clear"]);
    await downloads.clearAllCaches();
    expect(await db.getAudioCacheEntry(track.videoId)).toBeNull();
    expect(
      memFs.memExists(`file:///document/audio-cache/${track.videoId}.m4a`),
    ).toBe(false);
    expect(memFs.memDirExists("file:///cache/stream-cache")).toBe(false);
    expect(memFs.memDirExists("file:///cache/playpal-innertube")).toBe(false);
    expect(memFs.memExists("file:///cache/stream-cache/a.m4a")).toBe(false);
    expect(memFs.memExists("file:///cache/playpal-innertube/b")).toBe(false);
    await streamResolver.resolveAudioStream("fresh-clear", "high");
    expect(extractCalls).toEqual(["fresh-clear", "fresh-clear"]);
  });
  test("cacheTrackAudio skips work when an offline download already exists", async () => {
    settingsStorage.setCacheSongs(true);
    const track = makeTrack("downloaded-1");
    await seedOfflineDownload(track);
    await downloads.cacheTrackAudio(track, "high");
    expect(extractCalls).toEqual([]);
    expect(expoFetchCalls).toEqual([]);
    expect(await db.getAudioCacheEntry(track.videoId)).toBeNull();
  });
  test("downloadTrackOffline writes a .part file then atomically moves it", async () => {
    const track = makeTrack("offline-1");
    const validM4a = new Uint8Array(2048);
    validM4a.set([0, 0, 0, 24, 102, 116, 121, 112]);
    extractImpl = async (videoId) => [makeFormat(videoId)];
    expoFetchImpl = async () => ({
      ok: true,
      status: 206,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === "content-range" ? "bytes 0-2047/2048" : null,
      },
      bytes: async () => validM4a,
    });
    const uri = await downloads.downloadTrackOffline(track, "high");
    expect(uri).toBe("file:///document/downloads/offline-1.m4a");
    expect(memFs.memExists(uri)).toBe(true);
    expect(memFs.memExists("file:///document/downloads/offline-1.part")).toBe(
      false,
    );
    expect(
      Array.from((memFs.memReadFile(uri) ?? new Uint8Array()).slice(0, 8)),
    ).toEqual([0, 0, 0, 24, 102, 116, 121, 112]);
    const downloaded = await db.getDownloadedTracks();
    expect(downloaded.map((d) => d.videoId)).toContain(track.videoId);
    expect(downloaded[0].download.localUri).toBe(uri);
    expect(expoFetchCalls).toHaveLength(1);
  });
  test("formats gigabyte cache limits cleanly", () => {
    expect(audioCache.formatBytes(2 * 1024 * 1024 * 1024)).toBe("2 GB");
    expect(audioCache.formatBytes(1536 * 1024 * 1024)).toBe("1.5 GB");
  });
  test("writeChunkedStreamToFile distinguishes chunk timeout from external abort", async () => {
    const target = new memFs.File(
      memFs.Paths.document,
      "downloads/stall.part",
    ) as unknown as import("expo-file-system").File;
    const stream = {
      videoId: "stall-1",
      url: "https://example.com/stall",
      mimeType: "audio/mp4",
      clientUsed: "NEWPIPE-140",
      expiresAt: Number.MAX_SAFE_INTEGER,
      isOffline: false,
      contentLength: 8,
    };
    expoFetchImpl = async (_url, options) => {
      const sig = options?.signal as AbortSignal | undefined;
      return {
        ok: true,
        status: 206,
        headers: { get: () => "bytes 0-7/8" },
        bytes: () =>
          new Promise<Uint8Array>((_resolve, reject) => {
            sig?.addEventListener(
              "abort",
              () => {
                const err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
              },
              { once: true },
            );
          }),
      };
    };
    let timeoutErr: unknown = null;
    try {
      await downloads.writeChunkedStreamToFile(stream, target, undefined, 25);
    } catch (err) {
      timeoutErr = err;
    }
    expect(timeoutErr).toBeInstanceOf(Error);
    expect((timeoutErr as Error).name).not.toBe("AbortError");
    expect((timeoutErr as Error).message).toContain("timed out");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10);
    let abortErr: unknown = null;
    try {
      await downloads.writeChunkedStreamToFile(
        stream,
        target,
        controller.signal,
        5000,
      );
    } catch (err) {
      abortErr = err;
    }
    expect(abortErr).toBeInstanceOf(Error);
    expect((abortErr as Error).name).toBe("AbortError");
  });
});
function makeCallbacks() {
  return {
    onStatus: mock(() => {}),
    onTrackFinished: mock(() => {}),
    onError: mock((_msg: string) => {}),
    onNextTrack: mock(() => {}),
    onPreviousTrack: mock(() => {}),
    onToggleLike: mock(() => {}),
  };
}
describe("AudioPlaybackController state machine", () => {
  test("restarts an ended player from 0 and clears handled finish state", async () => {
    extractImpl = async (videoId) => [makeFormat(videoId)];
    const callbacks = makeCallbacks();
    playbackController.setCallbacks(callbacks);
    const track = makeTrack("ended-1");
    expect(
      await playbackController.playTrack(track, "high", {
        upcomingTracks: [],
        isLiked: false,
      }),
    ).toBe(true);
    const c = playbackController as unknown as Record<string, any>;
    player.status = {
      ...player.status,
      playing: false,
      playbackState: "ended",
      didJustFinish: false,
      isLoaded: true,
    };
    c.handledFinishForEpoch = true;
    const playsBefore = player.playCalls;
    playbackController.play();
    await wait(20);
    expect(player.seekCalls).toContain(0);
    expect(player.playCalls).toBeGreaterThan(playsBefore);
    expect(c.handledFinishForEpoch).toBe(false);
    expect(callbacks.onError).not.toHaveBeenCalled();
    c.handledFinishForEpoch = true;
    await playbackController.seekTo(15);
    expect(c.handledFinishForEpoch).toBe(false);
    playbackController.pause();
  });
  test("keeps doNotMixPersistent audio focus without switching to mixWithOthers", async () => {
    const track = makeTrack("focus-1");
    await seedOfflineDownload(track);
    await playbackController.playTrack(track, "high", {
      upcomingTracks: [],
      isLiked: false,
    });
    player.status = { ...player.status, playing: false };
    player.blockNextPlay = true;
    playbackController.play();
    await wait(50);
    expect(
      audioModeCalls.some((c) => c.interruptionMode === "mixWithOthers"),
    ).toBe(false);
    expect(
      audioModeCalls.every((c) => c.interruptionMode === "doNotMixPersistent"),
    ).toBe(true);
    playbackController.pause();
  });
  test("evicts corrupt persistent cache and caps cache retry attempts", async () => {
    const callbacks = makeCallbacks();
    playbackController.setCallbacks(callbacks);
    const track = makeTrack("corrupt-1");
    const cacheUri = await seedAudioCache(track);
    const validM4a = new Uint8Array(2048);
    validM4a.set([0, 0, 0, 24, 102, 116, 121, 112]);
    let extractCount = 0;
    extractImpl = async (videoId) => {
      extractCount += 1;
      if (extractCount <= 2) return [makeFormat(videoId, 140)];
      if (extractCount === 3) return [makeFormat(videoId, 251)];
      return [makeFormat(videoId, 141)];
    };
    expoFetchImpl = async () => ({
      ok: true,
      status: 206,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === "content-range" ? "bytes 0-2047/2048" : null,
      },
      bytes: async () => validM4a,
    });
    await playbackController.playTrack(track, "high", {
      upcomingTracks: [],
      isLiked: false,
    });
    const c = playbackController as unknown as Record<string, any>;
    expect(c.cacheAttempts).toBe(0);
    expect(player.replaceUri()).toBe(cacheUri);
    expect(extractCalls).toEqual([]);
    player.emitStatus({ error: "corrupt audio", playing: false });
    await wait(35);
    expect(await db.getAudioCacheEntry(track.videoId)).toBeNull();
    expect(memFs.memExists(cacheUri)).toBe(false);
    expect(extractCalls).toEqual(["corrupt-1"]);
    expect(expoFetchCalls).toHaveLength(0);
    expect(c.cacheAttempts).toBe(0);
    player.emitStatus({ error: "stream failed", playing: false });
    await wait(35);
    expect(expoFetchCalls).toHaveLength(1);
    expect(c.cacheAttempts).toBe(1);
    expect(player.replaceUri()).toBe(
      "file:///cache/stream-cache/corrupt-1.m4a",
    );
    player.emitStatus({ error: "still corrupt", playing: false });
    await wait(35);
    expect(expoFetchCalls).toHaveLength(2);
    expect(c.cacheAttempts).toBe(2);
    player.emitStatus({ error: "still corrupt final", playing: false });
    await wait(35);
    expect(callbacks.onError).toHaveBeenCalledTimes(1);
    expect(callbacks.onError.mock.calls[0]?.[0]).toContain(
      "still corrupt final",
    );
    playbackController.pause();
  });
  test("retries failed network streams fresh, skipping cache, before buffering", async () => {
    const callbacks = makeCallbacks();
    playbackController.setCallbacks(callbacks);
    const track = makeTrack("fresh-1");
    let calls = 0;
    extractImpl = async (videoId) => {
      calls += 1;
      if (calls === 1) {
        return [makeFormat(videoId, 140, "https://stream/fresh-1-a")];
      }
      return [
        makeFormat(videoId, 140, "https://stream/fresh-1-a"),
        makeFormat(videoId, 251, "https://stream/fresh-1-b"),
      ];
    };
    await playbackController.playTrack(track, "high", {
      upcomingTracks: [],
      isLiked: false,
    });
    expect(player.replaceUri()).toBe("https://stream/fresh-1-a");
    await seedAudioCache(track);
    player.emitStatus({ error: "network failed", playing: false });
    await wait(35);
    expect(calls).toBe(2);
    expect(player.replaceUri()).toBe("https://stream/fresh-1-b");
    expect(expoFetchCalls).toHaveLength(0);
    expect(callbacks.onError).not.toHaveBeenCalled();
    playbackController.pause();
  });
  test("uses fresh pre-resolved streams and discards them on quality mismatch", async () => {
    extractImpl = async (videoId) => [
      makeFormat(
        videoId,
        140,
        `https://stream/${videoId}-call-${extractCalls.length}`,
      ),
    ];
    await playbackController.syncUpcomingSlots([makeTrack("pre-1")], "high");
    expect(extractCalls).toEqual(["pre-1"]);
    await playbackController.playTrack(makeTrack("pre-1"), "high");
    expect(extractCalls).toEqual(["pre-1"]);
    expect(player.replaceUri()).toContain("pre-1-call-1");
    await playbackController.syncUpcomingSlots([makeTrack("pre-2")], "high");
    expect(extractCalls).toEqual(["pre-1", "pre-2"]);
    await playbackController.playTrack(makeTrack("pre-2"), "saver");
    expect(extractCalls).toEqual(["pre-1", "pre-2", "pre-2"]);
    expect(player.replaceUri()).toContain("pre-2-call-3");
    const c = playbackController as unknown as Record<string, any>;
    expect(c.preResolvedStreams.size).toBe(0);
    playbackController.pause();
  });
});
type CapturedCallbacks = {
  onTrackFinished: () => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onToggleLike: () => void;
  onStatus: (s: Record<string, unknown>) => void;
  onError: (msg: string) => void;
};
describe("Player queue and radio store", () => {
  let callbacks: CapturedCallbacks | null = null;
  let playTrackCalls: unknown[][] = [];
  let playTrackImpl: (...args: any[]) => Promise<boolean> = async () => true;
  let pauseCalls = 0;
  let syncCalls = 0;
  let radioDeferred: ((tracks: Track[]) => void) | null = null;
  function installPlaybackSpies() {
    const p = playbackController as unknown as Record<string, any>;
    callbacks = null;
    playTrackCalls = [];
    pauseCalls = 0;
    syncCalls = 0;
    p.setCallbacks = (cb: CapturedCallbacks) => {
      callbacks = cb;
    };
    p.playTrack = (...args: unknown[]) => {
      playTrackCalls.push(args);
      return playTrackImpl(...args);
    };
    p.pause = () => {
      pauseCalls += 1;
    };
    p.play = () => {};
    p.hasLoadedTrack = () => true;
    p.seekTo = async () => {};
    p.setRepeatMode = () => {};
    p.setPlaybackRate = () => {};
    p.syncUpcomingSlots = async () => {
      syncCalls += 1;
    };
    p.updateTrackLiked = () => {};
  }
  function resetStoreState() {
    usePlayerStore.setState({
      queue: [],
      originalQueue: [],
      queueIndex: 0,
      currentTrack: null,
      isPlaying: false,
      isBuffering: false,
      isResolving: false,
      playbackError: null,
      offlineNotice: null,
      playbackRate: 1,
      shuffle: false,
      repeatMode: "off",
      sleepTimerEndsAt: null,
      sleepTimerMinutes: null,
      lyrics: null,
      lyricsLoading: false,
    });
  }
  beforeEach(() => {
    installPlaybackSpies();
    resetStoreState();
    playTrackImpl = async () => true;
    radioDeferred = null;
  });
  test("playNext ignores the active track and inserts other tracks after it", async () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    const c = makeTrack("c");
    usePlayerStore.setState({ queue: [a, b], queueIndex: 0, currentTrack: a });
    usePlayerStore.getState().playNext(a);
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "b",
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    expect(settingsStorage.getLastQueueSnapshot().queue).toHaveLength(0);
    expect(syncCalls).toBe(0);
    usePlayerStore.getState().playNext(c);
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
    await wait(540);
    expect(
      settingsStorage.getLastQueueSnapshot().queue.map((t) => t.videoId),
    ).toEqual(["a", "c", "b"]);
  });
  test("skipNext at queue end with autoRadio off pauses instead of starting radio", async () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    libraryState.autoRadio = false;
    usePlayerStore.setState({
      queue: [a, b],
      queueIndex: 1,
      currentTrack: b,
      isPlaying: true,
    });
    await usePlayerStore.getState().skipNext();
    expect(fetchRadioCalls).toEqual([]);
    expect(pauseCalls).toBe(1);
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(playTrackCalls).toHaveLength(0);
  });
  test("onTrackFinished at queue end respects autoRadio off", () => {
    usePlayerStore.getState().init();
    expect(callbacks).not.toBeNull();
    const a = makeTrack("a");
    const b = makeTrack("b");
    libraryState.autoRadio = false;
    usePlayerStore.setState({
      queue: [a, b],
      queueIndex: 1,
      currentTrack: b,
      isPlaying: true,
    });
    callbacks?.onTrackFinished();
    expect(pauseCalls).toBe(1);
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(playTrackCalls).toHaveLength(0);
  });
  test("startRadioFromTrack advances past the seed at queue end", async () => {
    const seed = makeTrack("seed");
    const r1 = makeTrack("r1");
    const r2 = makeTrack("r2");
    fetchRadioImpl = async (videoId) =>
      videoId === seed.videoId ? [seed, r1, r2] : [];
    usePlayerStore.setState({
      queue: [seed],
      queueIndex: 0,
      currentTrack: seed,
    });
    await usePlayerStore.getState().skipNext();
    expect(playTrackCalls).toHaveLength(1);
    expect(playTrackCalls[0]?.[0]).toMatchObject({ videoId: "r1" });
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "seed",
      "r1",
      "r2",
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    expect(usePlayerStore.getState().currentTrack?.videoId).toBe("r1");
  });
  test("startRadioFromTrack ignores radio results after another track activates", async () => {
    const seed = makeTrack("seed-2");
    const other = makeTrack("other");
    fetchRadioImpl = (videoId) => {
      if (videoId !== seed.videoId) return Promise.resolve([]);
      return new Promise((resolve) => {
        radioDeferred = resolve;
      });
    };
    usePlayerStore.setState({
      queue: [seed],
      queueIndex: 0,
      currentTrack: seed,
    });
    const radioPromise = usePlayerStore
      .getState()
      .startRadioFromTrack(seed, { advancePastSeed: true });
    await wait(0);
    expect(radioDeferred).not.toBeNull();
    await usePlayerStore.getState().playTrack(other, [other], 0);
    radioDeferred?.([makeTrack("stale-radio")]);
    await radioPromise;
    expect(usePlayerStore.getState().currentTrack?.videoId).toBe("other");
    expect(usePlayerStore.getState().isResolving).toBe(false);
    expect(playTrackCalls).toHaveLength(1);
    expect(playTrackCalls[0]?.[0]).toMatchObject({ videoId: "other" });
  });
  test("playNext and removeFromQueue keep originalQueue synced across shuffle toggles", () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    const c = makeTrack("c");
    const d = makeTrack("d");
    usePlayerStore.setState({
      queue: [a, b, c],
      originalQueue: [a, b, c],
      queueIndex: 0,
      currentTrack: a,
      shuffle: false,
    });
    usePlayerStore.getState().playNext(d);
    usePlayerStore.getState().removeFromQueue(2);
    usePlayerStore.getState().toggleShuffle();
    expect(
      usePlayerStore
        .getState()
        .queue.map((t) => t.videoId)
        .sort(),
    ).toEqual(["a", "c", "d"]);
    usePlayerStore.getState().toggleShuffle();
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "d",
      "c",
    ]);
    usePlayerStore.getState().toggleShuffle();
    const shuffled = usePlayerStore.getState().queue;
    const e = makeTrack("e");
    usePlayerStore.getState().playNext(e);
    const removeIdx = usePlayerStore
      .getState()
      .queue.findIndex((t) => t.videoId === "c");
    usePlayerStore.getState().removeFromQueue(removeIdx);
    expect(shuffled.map((t) => t.videoId).sort()).toEqual(["a", "c", "d"]);
    usePlayerStore.getState().toggleShuffle();
    const finalIds = usePlayerStore.getState().queue.map((t) => t.videoId);
    expect(finalIds).toContain("e");
    expect(finalIds).not.toContain("c");
  });
  test("radio top-up updates originalQueue in both unshuffled and shuffled modes", async () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    const r1 = makeTrack("r1");
    const r2 = makeTrack("r2");
    libraryState.autoRadio = true;
    fetchRadioImpl = async () => [a, r1];
    usePlayerStore.setState({
      queue: [a],
      originalQueue: [a],
      queueIndex: 0,
      currentTrack: a,
      shuffle: false,
    });
    await usePlayerStore.getState().playTrack(a, [a], 0);
    await wait(20);
    expect(
      usePlayerStore.getState().originalQueue.map((t) => t.videoId),
    ).toEqual(["a", "r1"]);
    fetchRadioImpl = async () => [a, b, r1, r2];
    usePlayerStore.setState({
      queue: [a, b],
      originalQueue: [b, a],
      queueIndex: 0,
      currentTrack: a,
      shuffle: true,
    });
    await usePlayerStore.getState().skipNext();
    await wait(20);
    expect(
      usePlayerStore.getState().originalQueue.map((t) => t.videoId),
    ).toEqual(["b", "a", "r1", "r2"]);
  });
  test("insertQueueItemAt restores a removed track at its exact slot", () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    const c = makeTrack("c");
    usePlayerStore.setState({
      queue: [a, b, c],
      originalQueue: [a, b, c],
      queueIndex: 2,
      currentTrack: c,
      shuffle: false,
    });
    usePlayerStore.getState().removeFromQueue(1);
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "c",
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(1);
    usePlayerStore.getState().insertQueueItemAt(b, 1);
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(usePlayerStore.getState().queueIndex).toBe(2);
    expect(
      usePlayerStore.getState().originalQueue.map((t) => t.videoId),
    ).toEqual(["a", "b", "c"]);
  });
  test("togglePlayPause ignores taps while resolving", () => {
    const a = makeTrack("a");
    usePlayerStore.setState({
      queue: [a],
      originalQueue: [a],
      queueIndex: 0,
      currentTrack: a,
      isPlaying: false,
      isResolving: true,
    });
    usePlayerStore.getState().togglePlayPause();
    expect(playTrackCalls.length).toBe(0);
    expect(usePlayerStore.getState().isResolving).toBe(true);
  });
  test("removeFromQueue while shuffled removes only one duplicate from originalQueue", () => {
    const a = makeTrack("a");
    const b = makeTrack("b");
    usePlayerStore.setState({
      queue: [a, b, b],
      originalQueue: [a, b, b],
      queueIndex: 0,
      currentTrack: a,
      shuffle: true,
    });
    usePlayerStore.getState().removeFromQueue(1);
    expect(usePlayerStore.getState().queue.map((t) => t.videoId)).toEqual([
      "a",
      "b",
    ]);
    expect(
      usePlayerStore.getState().originalQueue.map((t) => t.videoId),
    ).toEqual(["a", "b"]);
  });
});
describe("Audit regression guards", () => {
  test("getDownloadedTracks preserves active downloading rows", async () => {
    const a = makeTrack("active_dl");
    await db.upsertTrack(a);
    await db.saveDownloadRecord({
      videoId: a.videoId,
      localUri: "file:///document/downloads/active_dl.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 0,
      status: "downloading",
      progress: 0.2,
      downloadedAt: Date.now(),
    });
    memFs.memSeedFile("file:///document/downloads/active_dl.m4a", 2048);
    const completed = await db.getDownloadedTracks();
    expect(completed).toEqual([]);
    expect(memFs.memExists("file:///document/downloads/active_dl.m4a")).toBe(
      true,
    );
  });
  test("addTrackToLocalPlaylist assigns distinct positions under concurrency", async () => {
    const plId = await db.createLocalPlaylist("Concurrent");
    const a = makeTrack("cp1");
    const b = makeTrack("cp2");
    await Promise.all([
      db.addTrackToLocalPlaylist(plId, a),
      db.addTrackToLocalPlaylist(plId, b),
    ]);
    const rows = await db.getLocalPlaylistTracks(plId);
    expect(rows.map((r) => r.videoId).sort()).toEqual(["cp1", "cp2"]);
  });
  test("writeChunkedStreamToFile rejects 200 OK after offset > 0 and misaligned 206 start", async () => {
    const validM4a = new Uint8Array([
      0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0,
    ]);
    const target = new memFs.File("file:///document/test-corrupt.part");
    let call = 0;
    expoFetchImpl = async () => {
      call++;
      if (call === 1)
        return {
          ok: true,
          status: 206,
          headers: new Headers({ "content-range": "bytes 0-15/32" }),
          bytes: async () => validM4a,
        } as unknown as Response;
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-length": "32" }),
        bytes: async () => validM4a,
      } as unknown as Response;
    };
    expect(
      downloads.writeChunkedStreamToFile(
        {
          videoId: "cw1",
          url: "https://example.com/a.m4a",
          mimeType: "audio/mp4",
          clientUsed: "NEWPIPE-140",
          expiresAt: Date.now() + 60000,
          isOffline: false,
        },
        target as unknown as Parameters<
          typeof downloads.writeChunkedStreamToFile
        >[1],
      ),
    ).rejects.toThrow("Unexpected 200");
    call = 0;
    expoFetchImpl = async () =>
      ({
        ok: true,
        status: 206,
        headers: new Headers({ "content-range": "bytes 5-20/32" }),
        bytes: async () => validM4a,
      }) as unknown as Response;
    expect(
      downloads.writeChunkedStreamToFile(
        {
          videoId: "cw2",
          url: "https://example.com/b.m4a",
          mimeType: "audio/mp4",
          clientUsed: "NEWPIPE-140",
          expiresAt: Date.now() + 60000,
          isOffline: false,
        },
        target as unknown as Parameters<
          typeof downloads.writeChunkedStreamToFile
        >[1],
      ),
    ).rejects.toThrow("Misaligned Content-Range");
  });
  test("writeChunkedStreamToFile continues past short 206 when totalBytes is unknown", async () => {
    const chunk1 = new Uint8Array(2048);
    chunk1.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    const chunk2 = new Uint8Array(1024);
    let call = 0;
    expoFetchImpl = async () => {
      call++;
      if (call === 1)
        return {
          ok: true,
          status: 206,
          headers: new Headers(),
          bytes: async () => chunk1,
        } as unknown as Response;
      if (call === 2)
        return {
          ok: true,
          status: 206,
          headers: new Headers(),
          bytes: async () => chunk2,
        } as unknown as Response;
      return {
        ok: true,
        status: 206,
        headers: new Headers(),
        bytes: async () => new Uint8Array(0),
      } as unknown as Response;
    };
    const target = new memFs.File("file:///document/test-short206.part");
    const size = await downloads.writeChunkedStreamToFile(
      {
        videoId: "cw3",
        url: "https://example.com/c.m4a",
        mimeType: "audio/mp4",
        clientUsed: "NEWPIPE-140",
        expiresAt: Date.now() + 60_000,
        isOffline: false,
      },
      target as unknown as Parameters<
        typeof downloads.writeChunkedStreamToFile
      >[1],
    );
    expect(size).toBe(3072);
    expect(call).toBe(3);
  });
  test("bufferStreamToCache hit preserves client prefix instead of CACHE", async () => {
    const validM4a = new Uint8Array(2048);
    validM4a.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    extractImpl = async () => [
      {
        url: "https://example.com/hit.m4a",
        mimeType: "audio/mp4",
        bitrate: 128_000,
        itag: 140,
        contentLength: 2048,
        isAudioOnly: true,
        isOriginalTrack: true,
        deliveryMethod: "PROGRESSIVE_HTTP",
      },
    ];
    expoFetchImpl = async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-length": "2048" }),
        bytes: async () => validM4a,
      }) as unknown as Response;
    const first = await downloads.bufferStreamToCache("hit_test");
    const second = await downloads.bufferStreamToCache("hit_test");
    expect(first.clientUsed).toBe("NEWPIPE-140-CACHE");
    expect(second.clientUsed).toBe("NEWPIPE-140-CACHE");
  });
  test("ensureAudioMode still runs on back-to-back calls with same mode", async () => {
    const modeCalls: unknown[] = [];
    audioModeImpl = async (opts) => {
      modeCalls.push(opts.interruptionMode);
    };
    (playbackController as any).audioModeConfigured = false;
    const p1 = (playbackController as any).ensureAudioMode();
    const p2 = (playbackController as any).ensureAudioMode();
    await Promise.all([p1, p2]);
    expect(modeCalls).toEqual(["doNotMixPersistent"]);
  });
  test("pruneDirectoryByMaxFiles skips .part files and active stream URI", () => {
    const dir = new memFs.Directory(memFs.Paths.cache, "stream-cache");
    memFs.memSeedFile("file:///cache/stream-cache/active.m4a", 2048);
    memFs.memSeedFile("file:///cache/stream-cache/temp.part", 2048);
    memFs.memSeedFile("file:///cache/stream-cache/old.m4a", 2048);
    const deleted = pruneDirectoryByMaxFiles(
      dir as unknown as import("expo-file-system").Directory,
      1,
      (file) =>
        file.name.endsWith(".part") ||
        file.uri === "file:///cache/stream-cache/active.m4a",
    );
    expect(deleted).toEqual([]);
    expect(memFs.memExists("file:///cache/stream-cache/active.m4a")).toBe(true);
    expect(memFs.memExists("file:///cache/stream-cache/temp.part")).toBe(true);
    expect(memFs.memExists("file:///cache/stream-cache/old.m4a")).toBe(true);
  });
  test("cancelCacheJobs preserves foreground aborts while cancelAllStreamJobs cancels them", () => {
    const fg = new AbortController();
    const startEpoch = cacheJobs.getForegroundEpoch();
    cacheJobs.trackForegroundAbort(fg);
    cacheJobs.cancelCacheJobs();
    expect(fg.signal.aborted).toBe(false);
    expect(cacheJobs.getForegroundEpoch()).toBe(startEpoch);
    cacheJobs.cancelAllStreamJobs();
    expect(fg.signal.aborted).toBe(true);
    expect(cacheJobs.getForegroundEpoch()).toBe(startEpoch + 1);
    cacheJobs.untrackForegroundAbort(fg);
  });
  test("writeChunkedStreamToFile treats HTTP 416 after offset > 0 with unknown total as EOF", async () => {
    const chunk = new Uint8Array(2048);
    chunk.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    let call = 0;
    expoFetchImpl = async () => {
      call++;
      if (call === 1)
        return {
          ok: true,
          status: 206,
          headers: new Headers(),
          bytes: async () => chunk,
        } as unknown as Response;
      return {
        ok: false,
        status: 416,
        headers: new Headers(),
        body: { cancel: async () => {} },
      } as unknown as Response;
    };
    const target = new memFs.File("file:///document/test-416.part");
    const size = await downloads.writeChunkedStreamToFile(
      {
        videoId: "cw416",
        url: "https://example.com/416.m4a",
        mimeType: "audio/mp4",
        clientUsed: "NEWPIPE-140",
        expiresAt: Date.now() + 60_000,
        isOffline: false,
      },
      target as unknown as Parameters<
        typeof downloads.writeChunkedStreamToFile
      >[1],
    );
    expect(size).toBe(2048);
    expect(call).toBe(2);
  });
  test("bufferStreamToCache rejects payloads at or below MIN_VALID_AUDIO_BYTES", async () => {
    extractImpl = async (videoId) => [makeFormat(videoId)];
    expoFetchImpl = async () => ({
      ok: true,
      status: 206,
      headers: new Headers({ "content-range": "bytes 0-7/8" }),
      bytes: async () => new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]),
    });
    expect(downloads.bufferStreamToCache("tiny-buf")).rejects.toThrow(
      "Buffered stream file is empty",
    );
  });
  test("downloadTrackOffline falls back to network if cached source vanishes mid-copy", async () => {
    const track = makeTrack("vanished-cache");
    const cacheUri = await seedAudioCache(track, 2048);
    memFs.memDelete(cacheUri);
    const validM4a = new Uint8Array(2048);
    validM4a.set([0, 0, 0, 24, 102, 116, 121, 112]);
    extractImpl = async (videoId) => [makeFormat(videoId)];
    expoFetchImpl = async () => ({
      ok: true,
      status: 206,
      headers: new Headers({ "content-range": "bytes 0-2047/2048" }),
      bytes: async () => validM4a,
    });
    const uri = await downloads.downloadTrackOffline(track, "high");
    expect(uri).toBe("file:///document/downloads/vanished-cache.m4a");
    expect(extractCalls).toEqual(["vanished-cache"]);
    expect(memFs.memExists(uri)).toBe(true);
  });
  test("removeOfflineDownload aborts in-flight download without persisting record", async () => {
    const track = makeTrack("abort-dl");
    extractImpl = async (videoId) => [makeFormat(videoId)];
    expoFetchImpl = async (_url, options) => {
      const sig = options?.signal as AbortSignal | undefined;
      return {
        ok: true,
        status: 206,
        headers: new Headers({ "content-range": "bytes 0-2047/2048" }),
        bytes: () =>
          new Promise<Uint8Array>((_resolve, reject) => {
            sig?.addEventListener(
              "abort",
              () => {
                const err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
              },
              { once: true },
            );
          }),
      };
    };
    const dlPromise = downloads.downloadTrackOffline(track, "high");
    await wait(15);
    await downloads.removeOfflineDownload(track.videoId);
    expect(dlPromise).rejects.toMatchObject({ name: "AbortError" });
    expect(await db.getLocalDownloadUri(track.videoId)).toBeNull();
  });
  test("failed playTrack clears stale player source and skips buffer fallback on no playable formats", async () => {
    const okTrack = makeTrack("prev-ok");
    await seedOfflineDownload(okTrack);
    expect(
      await playbackController.playTrack(okTrack, "high", {
        upcomingTracks: [],
        isLiked: false,
      }),
    ).toBe(true);
    const badTrack = makeTrack("no-formats");
    extractImpl = async () => {
      throw new Error("no playable NewPipe formats");
    };
    const c = playbackController as unknown as Record<string, any>;
    expect(
      playbackController.playTrack(badTrack, "high", {
        upcomingTracks: [],
        isLiked: false,
      }),
    ).rejects.toThrow("no playable NewPipe formats");
    expect(player.replaceCalls.at(-1)).toBeNull();
    expect(c.lockScreenBound).toBe(false);
    expect(c.sourceEpoch).toBe(0);
    const playsBefore = player.playCalls;
    playbackController.play();
    expect(player.playCalls).toBe(playsBefore);
    player.emitStatus({ error: "no playable NewPipe formats", playing: false });
    await wait(20);
    expect(expoFetchCalls).toHaveLength(0);
  });
  test("lrclib skips /api/search when title and artist are blank", async () => {
    const result = await fetchLyricsForTrack({
      ...makeTrack("blank-meta"),
      title: "",
      artists: [{ name: "Unknown Artist" }],
      artistNames: "Unknown Artist",
    });
    expect(httpCalls).toHaveLength(0);
    expect(result.source).toBe("none");
  });
});
describe("Scalability, recovery, cache limits, and saved library", () => {
  test("maps typed extraction errors and strips raw native wrappers", () => {
    expect(getErrorCode("ERR_NETWORK_OFFLINE: lost")).toBe(
      "ERR_NETWORK_OFFLINE",
    );
    expect(
      toUserPlaybackError({ code: "ERR_RECAPTCHA_429", message: "429" }),
    ).toContain("rate-limited");
    expect(
      toUserPlaybackError({
        code: "ERR_CONTENT_UNAVAILABLE",
        message: "blocked",
      }),
    ).toContain("unavailable");
    expect(
      toUserPlaybackError({
        code: "ERR_EXTRACTION_FAILED",
        message: "Failed (403)",
      }),
    ).toContain("(403)");
    expect(
      toUserPlaybackError(
        new Error(
          "Call to function 'extractAudioStreams' has been rejected\nCaused by: oops",
        ),
      ),
    ).toBe("Unable to stream this track.");
  });
  test("auto-resets extractor on first extraction failure, ignores unavailable content, and respects cooldown", async () => {
    const realNow = Date.now;
    let nowMs = realNow() + 120_000;
    Date.now = () => nowMs;
    try {
      const unavailable = Object.assign(new Error("gone"), {
        code: "ERR_CONTENT_UNAVAILABLE",
      });
      extractImpl = async () => {
        throw unavailable;
      };
      expect(
        streamResolver.resolveAudioStream("unavail-1", "high"),
      ).rejects.toThrow("gone");
      expect(resetExtractorCalls).toBe(0);
      let failCount = 0;
      extractImpl = async (videoId) => {
        failCount += 1;
        if (failCount === 1)
          throw Object.assign(new Error("boom (403)"), {
            code: "ERR_EXTRACTION_FAILED",
          });
        return [makeFormat(videoId)];
      };
      const recovered = await streamResolver.resolveAudioStream(
        "fail-1",
        "high",
      );
      expect(recovered.clientUsed).toBe("NEWPIPE-140");
      expect(resetExtractorCalls).toBe(1);
      nowMs += 1_000;
      expect(await streamResolver.resetStreamingSession()).toBe(false);
      expect(resetExtractorCalls).toBe(1);
      nowMs += 61_000;
      expect(await streamResolver.resetStreamingSession()).toBe(true);
      expect(resetExtractorCalls).toBe(2);
    } finally {
      Date.now = realNow;
    }
  });
  test("SQLite sorts liked, downloads, cached, and history pages and aggregates cache stats", async () => {
    const alpha = {
      ...makeTrack("sort-a"),
      title: "Alpha",
      artistNames: "Zed",
    };
    const beta = { ...makeTrack("sort-b"), title: "Beta", artistNames: "Amy" };
    await db.toggleTrackLike(alpha);
    await db.toggleTrackLike(beta);
    expect(await db.getLikedCount()).toBe(2);
    expect((await db.getLikedIds()).size).toBe(2);
    expect(
      (await db.getLikedTracksPage(10, 0, "title")).map((t) => t.videoId),
    ).toEqual(["sort-a", "sort-b"]);
    expect(
      (await db.getLikedTracksPage(10, 0, "artist")).map((t) => t.videoId),
    ).toEqual(["sort-b", "sort-a"]);
    await seedOfflineDownload(alpha, 100);
    await seedOfflineDownload(beta, 200);
    expect(await db.getDownloadedCount()).toBe(2);
    expect((await db.getRecentDownloads(1)).length).toBe(1);
    expect(
      (await db.getDownloadedTracksPage(10, 0, "artist")).map((t) => t.videoId),
    ).toEqual(["sort-b", "sort-a"]);
    await seedAudioCache(alpha, 1200);
    await seedAudioCache(beta, 800);
    expect(await db.getAudioCacheStats()).toEqual({ files: 2, bytes: 2000 });
    expect(
      (await db.getCachedTracksPage(10, 0, "artist")).map((t) => t.videoId),
    ).toEqual(["sort-b", "sort-a"]);
    await db.recordPlayHistory(alpha);
    await db.recordPlayHistory(beta);
    expect(
      (await db.getHistoryPage(10, 0, "title")).map((t) => t.videoId),
    ).toEqual(["sort-a", "sort-b"]);
    const known = await db.getKnownTrackIds();
    expect(known.has("sort-a") && known.has("sort-b")).toBe(true);
  });
  test("enforces configured cache limit and skips eviction when unlimited (0)", async () => {
    const t1 = makeTrack("evict-1");
    const t2 = makeTrack("evict-2");
    await db.upsertTrack(t1);
    await db.upsertTrack(t2);
    memFs.memSeedFile("file:///document/audio-cache/evict-1.m4a", 3000);
    memFs.memSeedFile("file:///document/audio-cache/evict-2.m4a", 3000);
    await db.upsertAudioCacheEntry({
      videoId: t1.videoId,
      relPath: "audio-cache/evict-1.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 3000,
      cachedAt: 1,
      lastPlayedAt: 1,
    });
    await db.upsertAudioCacheEntry({
      videoId: t2.videoId,
      relPath: "audio-cache/evict-2.m4a",
      mimeType: "audio/mp4",
      sizeBytes: 3000,
      cachedAt: 2,
      lastPlayedAt: 2,
    });
    settingsStorage.setCacheLimitBytes(0);
    await audioCache.enforceCacheLimit();
    expect((await db.getAudioCacheStats()).files).toBe(2);
    settingsStorage.setCacheLimitBytes(4000);
    await audioCache.enforceCacheLimit();
    expect((await db.getAudioCacheStats()).files).toBe(1);
    expect(await db.getAudioCacheEntry("evict-1")).toBeNull();
    expect(await db.getAudioCacheEntry("evict-2")).not.toBeNull();
    settingsStorage.setCacheLimitBytes(512 * 1024 * 1024);
    expect(settingsStorage.getCacheLimitBytes()).toBe(512 * 1024 * 1024);
  });
  test("toggles saved collections, followed artists, and taste seeds", async () => {
    expect(
      await db.toggleSavedCollection({
        id: "PL123",
        kind: "playlist",
        title: "Mix",
        subtitle: "YT",
        artworkUrl: "",
      }),
    ).toBe(true);
    expect(
      await db.toggleSavedCollection({
        id: "MPRE1",
        kind: "album",
        title: "Album",
        subtitle: "2026",
        artworkUrl: "",
      }),
    ).toBe(true);
    expect(await db.getSavedCollections()).toHaveLength(2);
    expect(
      await db.toggleSavedCollection({
        id: "PL123",
        kind: "playlist",
        title: "Mix",
        subtitle: "YT",
        artworkUrl: "",
      }),
    ).toBe(false);
    expect(await db.getSavedCollections()).toHaveLength(1);
    expect(
      await db.toggleFollowedArtist({
        artistId: "UC1",
        name: "Artist 1",
        subtitle: "1M",
        artworkUrl: "",
      }),
    ).toBe(true);
    expect(await db.getFollowedArtists()).toHaveLength(1);
    const likedTrack = makeTrack("seed-like");
    await db.toggleTrackLike(likedTrack);
    const seeds = await db.getTasteSeeds();
    expect(seeds.followedArtists.map((a) => a.artistId)).toEqual(["UC1"]);
    expect(seeds.likedTracks.map((t) => t.videoId)).toEqual(["seed-like"]);
    expect(
      await db.toggleFollowedArtist({
        artistId: "UC1",
        name: "Artist 1",
        subtitle: "1M",
        artworkUrl: "",
      }),
    ).toBe(false);
    expect(await db.getFollowedArtists()).toHaveLength(0);
    const raceSave = await Promise.all([
      db.toggleSavedCollection({
        id: "RACE1",
        kind: "album",
        title: "Race",
        subtitle: "",
        artworkUrl: "",
      }),
      db.toggleSavedCollection({
        id: "RACE1",
        kind: "album",
        title: "Race",
        subtitle: "",
        artworkUrl: "",
      }),
    ]);
    expect(raceSave.sort()).toEqual([false, true]);
  });
});
describe("Performance audit regressions", () => {
  test("cn preserves custom @theme font-size tokens alongside color tokens", async () => {
    const { cn } = await import("@/lib/cn");
    expect(cn("text-body font-semibold", "text-foreground")).toBe(
      "text-body font-semibold text-foreground",
    );
    expect(cn("text-caption font-bold", "text-primary")).toBe(
      "text-caption font-bold text-primary",
    );
    expect(cn("text-body text-primary", "text-card text-foreground")).toBe(
      "text-card text-foreground",
    );
  });
  test("caches ranked stream candidates across excludeClients and excludeHls calls", async () => {
    extractImpl = async (videoId) => [
      makeFormat(videoId, 140),
      { ...makeFormat(videoId, 251), mimeType: "audio/webm" },
    ];
    const first = await streamResolver.resolveAudioStream("cand-1", "high", {
      excludeHls: true,
    });
    expect(first.clientUsed).toBe("NEWPIPE-140");
    expect(extractCalls).toHaveLength(1);
    const second = await streamResolver.resolveAudioStream("cand-1", "high", {
      excludeClients: ["NEWPIPE-140"],
      excludeHls: true,
    });
    expect(second.clientUsed).toBe("NEWPIPE-251");
    expect(extractCalls).toHaveLength(1);
  });
  test("does not reset extractor on ERR_RECAPTCHA_429", async () => {
    const prevResets = resetExtractorCalls;
    extractImpl = async () => {
      const err = new Error("Rate limited") as Error & { code?: string };
      err.code = "ERR_RECAPTCHA_429";
      throw err;
    };
    expect(streamResolver.resolveAudioStream("rl-1", "high")).rejects.toThrow();
    expect(resetExtractorCalls).toBe(prevResets);
  });
  test("caches empty lyrics results and skips LRCLIB when cleaned title is blank", async () => {
    const before = httpCalls.length;
    const emptyTitle = { ...makeTrack("empty-1"), title: "   " };
    const res1 = await fetchLyricsForTrack(emptyTitle);
    const res2 = await fetchLyricsForTrack(emptyTitle);
    expect(res1.source).toBe("none");
    expect(res2.source).toBe("none");
    expect(httpCalls.length).toBe(before);
    expect(ytmCalls.length).toBe(1);
  });
  test("stops LRCLIB search after an exact-lookup timeout", async () => {
    const before = httpCalls.length;
    httpFetchImpl = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };
    await fetchLyricsForTrack(makeTrack("timeout-1"));
    expect(httpCalls.length - before).toBe(1);
  });
  test("deduplicates concurrent auto and manual update checks and cools down on 403", async () => {
    const before = httpCalls.length;
    httpFetchImpl = async () => {
      await wait(15);
      return {
        response: new Response("{}", { status: 403 }),
        dispose: () => {},
      };
    };
    const [a, b] = await Promise.all([
      checkAndPromptForUpdate({ force: false }),
      checkAndPromptForUpdate({ force: true }),
    ]);
    expect(httpCalls.length - before).toBe(1);
    expect(a.status).toBe("error");
    expect(b.status).toBe("error");
    expect(settingsStorage.getLastUpdateCheckAt()).toBeGreaterThan(0);
  });
  test("caps oversized HTTP 200 downloads in writeChunkedStreamToFile", async () => {
    expoFetchImpl = async () => ({
      ok: true,
      status: 200,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === "content-length"
            ? String(200 * 1024 * 1024)
            : null,
      },
      bytes: async () => new Uint8Array(10),
    });
    const out = new memFs.File(memFs.Paths.cache, "too-big.part");
    expect(
      downloads.writeChunkedStreamToFile(
        {
          videoId: "big-1",
          url: "https://example.com/big.m4a",
          mimeType: "audio/mp4",
          clientUsed: "NEWPIPE-140",
          expiresAt: Date.now() + 60000,
          isOffline: false,
        },
        out as unknown as Parameters<
          typeof downloads.writeChunkedStreamToFile
        >[1],
      ),
    ).rejects.toThrow(/maximum size limit/i);
  });
  test("deduplicates downloaded and cached tracks in getOfflinePlayableTracks", async () => {
    const shared = makeTrack("shared-1");
    const cachedOnly = makeTrack("cached-1");
    await seedOfflineDownload(shared);
    await seedAudioCache(shared);
    await seedAudioCache(cachedOnly);
    const offline = await downloads.getOfflinePlayableTracks();
    expect(offline.map((t) => t.videoId)).toEqual(["shared-1", "cached-1"]);
  });
  test("enforces 250-row play_history cap and returns recent unique history first", async () => {
    for (let i = 0; i < 255; i++) {
      await db.recordPlayHistory(makeTrack(`h-${i}`));
    }
    const page = await db.getHistoryPage(5, 0, "recent");
    expect(page).toHaveLength(5);
    expect(page[0].videoId).toBe("h-254");
    expect(await db.getHistoryCount()).toBe(250);
  });
  test("preserves originalQueue when playTrack runs without newQueue while shuffled", async () => {
    const t1 = makeTrack("sh-1");
    const t2 = makeTrack("sh-2");
    const t3 = makeTrack("sh-3");
    await seedOfflineDownload(t1);
    await seedOfflineDownload(t2);
    await seedOfflineDownload(t3);
    const orig = [t1, t2, t3];
    usePlayerStore.setState({
      queue: [t3, t1, t2],
      originalQueue: orig,
      queueIndex: 0,
      shuffle: true,
    });
    await usePlayerStore.getState().playTrack(t2);
    expect(usePlayerStore.getState().originalQueue).toEqual(orig);
  });
  test("ignores stale extraction finishing after forceRefresh", async () => {
    const realNow = Date.now;
    Date.now = () => realNow() + 60_000;
    try {
      streamResolver.clearResolvedStreamCache();
      let resolveOld!: (v: ReturnType<typeof makeFormat>[]) => void;
      let call = 0;
      extractImpl = async (videoId) => {
        call++;
        if (call === 1)
          return new Promise((res) => {
            resolveOld = res;
          });
        return [
          {
            ...makeFormat(videoId),
            url: "https://example.com/fresh.m4a&expire=4102444800",
          },
        ];
      };
      const oldPromise = streamResolver.resolveAudioStream("race-1", "high", {
        skipOffline: true,
        skipCache: true,
      });
      await wait(5);
      const fresh = await streamResolver.resolveAudioStream("race-1", "high", {
        skipOffline: true,
        skipCache: true,
        forceRefresh: true,
      });
      resolveOld([
        {
          ...makeFormat("race-1"),
          url: "https://example.com/stale.m4a&expire=4102444800",
        },
      ]);
      await oldPromise;
      const cached = await streamResolver.resolveAudioStream("race-1", "high", {
        skipOffline: true,
        skipCache: true,
      });
      expect(fresh.url).toContain("fresh.m4a");
      expect(cached.url).toContain("fresh.m4a");
    } finally {
      Date.now = realNow;
    }
  });
  test("resetStreamingSession returns false when resetExtractor throws", async () => {
    const realNow = Date.now;
    Date.now = () => realNow() + 600_000;
    try {
      resetExtractorImpl = async () => {
        throw new Error("native reset failed");
      };
      expect(await streamResolver.resetStreamingSession()).toBe(false);
    } finally {
      Date.now = realNow;
    }
  });
  test("caches recovered stream after auto-reset including on forceRefresh", async () => {
    const realNow = Date.now;
    const prevExtract = extractImpl;
    const prevReset = resetExtractorImpl;
    Date.now = () => realNow() + 1_200_000;
    try {
      streamResolver.clearResolvedStreamCache();
      let calls = 0;
      resetExtractorImpl = async () => {};
      extractImpl = async (videoId) => {
        calls++;
        if (calls === 1) throw new Error("transient extractor failure");
        return [
          {
            ...makeFormat(videoId),
            url: "https://example.com/recovered.m4a&expire=4102444800",
          },
        ];
      };
      const first = await streamResolver.resolveAudioStream(
        "recover-cache-1",
        "high",
        { skipOffline: true, skipCache: true, forceRefresh: true },
      );
      const second = await streamResolver.resolveAudioStream(
        "recover-cache-1",
        "high",
        { skipOffline: true, skipCache: true },
      );
      expect(calls).toBe(2);
      expect(first.url).toContain("recovered.m4a");
      expect(second.url).toContain("recovered.m4a");
    } finally {
      extractImpl = prevExtract;
      resetExtractorImpl = prevReset;
      Date.now = realNow;
    }
  });
  test("removeAllOfflineDownloads blocks concurrent download starts until wipe finishes", async () => {
    const realNow = Date.now;
    Date.now = () => realNow() + 60_000;
    try {
      const validM4a = new Uint8Array(2048);
      validM4a.set([
        0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20,
      ]);
      extractImpl = async (videoId) => [makeFormat(videoId)];
      const baseFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-length": String(validM4a.byteLength) }),
        bytes: async () => validM4a,
      });
      let releaseFirst!: () => void;
      let first = true;
      expoFetchImpl = async () => {
        if (first) {
          first = false;
          await new Promise<void>((res) => {
            releaseFirst = res;
          });
        }
        return baseFetch();
      };
      const dl1 = downloads.downloadTrackOffline(makeTrack("clr-1"), "high");
      await wait(10);
      const clearPromise = downloads.removeAllOfflineDownloads();
      const dl2 = downloads.downloadTrackOffline(makeTrack("clr-2"), "high");
      releaseFirst();
      await dl1.catch(() => {});
      await Promise.all([clearPromise, dl2]);
      expect(await db.getLocalDownloadUri("clr-2")).not.toBeNull();
    } finally {
      Date.now = realNow;
    }
  });
  test("fetchWithTimeout rejects with TimeoutError and forwards upstream abort reason", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = ((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(init.signal?.reason),
          { once: true },
        );
      })) as typeof fetch;
    try {
      await expect(
        realFetchWithTimeout("https://example.com/slow", {
          timeoutMs: 15,
        }),
      ).rejects.toMatchObject({ name: "TimeoutError" });
      const reason = realCreateTimeoutError("custom-reason");
      const controller = new AbortController();
      const pending = realFetchWithTimeout("https://example.com/abort", {
        timeoutMs: 5000,
        signal: controller.signal,
      });
      controller.abort(reason);
      await expect(pending).rejects.toBe(reason);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
  test("checkAndPromptForUpdate handles 204 as none and cancels non-OK bodies", async () => {
    let canceled = 0;
    httpFetchImpl = async () => ({
      response: {
        ok: false,
        status: 500,
        body: {
          cancel: async () => {
            canceled += 1;
          },
        },
        json: async () => ({}),
      } as unknown as Response,
      dispose: () => {},
    });
    const errOutcome = await checkAndPromptForUpdate({ force: true });
    expect(errOutcome.status).toBe("error");
    expect(canceled).toBe(1);
    httpFetchImpl = async () => ({
      response: {
        ok: true,
        status: 204,
        body: { cancel: async () => {} },
        json: async () => {
          throw new Error("should not parse 204");
        },
      } as unknown as Response,
      dispose: () => {},
    });
    const emptyOutcome = await checkAndPromptForUpdate({ force: true });
    expect(emptyOutcome.status).toBe("none");
  });
  test("checkAndPromptForUpdate uses consistent wording for draft releases", async () => {
    httpFetchImpl = async () =>
      jsonResponse({ tag_name: "v9.9.9", draft: true }, 200);
    const outcome = await checkAndPromptForUpdate({ force: true });
    expect(outcome.status).toBe("up-to-date");
    expect(useUiStore.getState().toast?.message).toContain(
      "is the latest release.",
    );
  });
});
