import { File, Paths } from "expo-file-system";
import * as SQLite from "expo-sqlite";
import {
  isValidAudioFile,
  safeDeleteFile,
} from "@/services/storage/file-utils";
import type {
  DownloadRecord,
  FollowedArtist,
  LocalPlaylist,
  SavedCollection,
  Track,
  TrackSortMode,
} from "@/types/music";
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
const MAX_HISTORY_ROWS = 250;
const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS tracks (
  video_id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  artist_names TEXT NOT NULL,
  artists_json TEXT NOT NULL,
  album_id TEXT,
  album_name TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  duration_text TEXT NOT NULL DEFAULT '0:00',
  artwork_url TEXT NOT NULL DEFAULT '',
  artwork_thumb_url TEXT,
  is_liked INTEGER NOT NULL DEFAULT 0,
  liked_at INTEGER
);
CREATE TABLE IF NOT EXISTS playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id INTEGER NOT NULL,
  video_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (playlist_id, video_id),
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
  FOREIGN KEY (video_id) REFERENCES tracks(video_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS play_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  played_at INTEGER NOT NULL,
  FOREIGN KEY (video_id) REFERENCES tracks(video_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_play_history_played_at ON play_history(played_at DESC);
CREATE TABLE IF NOT EXISTS downloads (
  video_id TEXT PRIMARY KEY NOT NULL,
  local_uri TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/mp4',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  progress REAL NOT NULL DEFAULT 1.0,
  downloaded_at INTEGER NOT NULL,
  FOREIGN KEY (video_id) REFERENCES tracks(video_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS audio_cache (
  video_id TEXT PRIMARY KEY NOT NULL,
  rel_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/mp4',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  cached_at INTEGER NOT NULL,
  last_played_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status, downloaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_playlist_tracks_order ON playlist_tracks(playlist_id, position);
CREATE INDEX IF NOT EXISTS idx_tracks_liked ON tracks(is_liked, liked_at DESC);
CREATE INDEX IF NOT EXISTS idx_tracks_liked_title ON tracks(is_liked, title COLLATE NOCASE, liked_at DESC);
CREATE INDEX IF NOT EXISTS idx_tracks_liked_artist ON tracks(is_liked, artist_names COLLATE NOCASE, title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_play_history_video_played ON play_history(video_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_audio_cache_last_played ON audio_cache(last_played_at DESC, cached_at DESC);
CREATE TABLE IF NOT EXISTS saved_collections (
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('album', 'playlist')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  artwork_url TEXT NOT NULL DEFAULT '',
  saved_at INTEGER NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE INDEX IF NOT EXISTS idx_saved_collections_saved_at ON saved_collections(saved_at DESC);
CREATE TABLE IF NOT EXISTS followed_artists (
  artist_id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  artwork_url TEXT NOT NULL DEFAULT '',
  followed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_followed_artists_at ON followed_artists(followed_at DESC);
`;
const INDEX_MIGRATION_V3_SQL = `
DROP INDEX IF EXISTS idx_downloads_status;
DROP INDEX IF EXISTS idx_tracks_liked_title;
DROP INDEX IF EXISTS idx_tracks_liked_artist;
DROP INDEX IF EXISTS idx_audio_cache_last_played;
DROP INDEX IF EXISTS idx_saved_collections_saved_at;
CREATE INDEX idx_downloads_status ON downloads(status, downloaded_at DESC);
CREATE INDEX idx_tracks_liked_title ON tracks(is_liked, title COLLATE NOCASE, liked_at DESC);
CREATE INDEX idx_tracks_liked_artist ON tracks(is_liked, artist_names COLLATE NOCASE, title COLLATE NOCASE);
CREATE INDEX idx_audio_cache_last_played ON audio_cache(last_played_at DESC, cached_at DESC);
CREATE INDEX idx_saved_collections_saved_at ON saved_collections(saved_at DESC);
PRAGMA user_version = 3;
`;
async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync("playpal.db");
      const existing = await db.getFirstAsync(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'tracks'",
      );
      const ver = existing
        ? await db.getFirstAsync<{ user_version: number }>(
            "PRAGMA user_version",
          )
        : null;
      await db.execAsync(SCHEMA_SQL);
      if (!existing) await db.execAsync("PRAGMA user_version = 3;");
      else if ((ver?.user_version ?? 0) < 3)
        await db.execAsync(INDEX_MIGRATION_V3_SQL);
      return db;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}
type TrackRow = {
  video_id: string;
  title: string;
  artist_names: string;
  artists_json: string;
  album_id: string | null;
  album_name: string | null;
  duration_sec: number;
  duration_text: string;
  artwork_url: string;
  artwork_thumb_url: string | null;
};
function rowToTrack(row: TrackRow): Track {
  let artists = [{ name: row.artist_names }];
  try {
    const parsed = JSON.parse(row.artists_json);
    if (Array.isArray(parsed) && parsed.length > 0) artists = parsed;
  } catch {}
  return {
    videoId: row.video_id,
    title: row.title,
    artists,
    artistNames: row.artist_names,
    album: row.album_name
      ? { id: row.album_id ?? undefined, name: row.album_name }
      : undefined,
    durationSec: row.duration_sec,
    durationText: row.duration_text,
    artworkUrl: row.artwork_url,
    artworkThumbUrl: row.artwork_thumb_url ?? row.artwork_url,
  };
}
async function queryTracks(
  sql: string,
  ...params: (string | number | null)[]
): Promise<Track[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(sql, ...params);
  return rows.map(rowToTrack);
}
function trackOrderClause(sortMode: TrackSortMode, recentExpr: string): string {
  if (sortMode === "title")
    return `t.title COLLATE NOCASE ASC, ${recentExpr} DESC`;
  if (sortMode === "artist")
    return "t.artist_names COLLATE NOCASE ASC, t.title COLLATE NOCASE ASC";
  return `${recentExpr} DESC`;
}
async function yieldIfNeeded(index: number): Promise<void> {
  if (index > 0 && index % 25 === 0)
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
}
async function upsertTrackWithDb(
  db: SQLite.SQLiteDatabase,
  track: Track,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO tracks (
      video_id, title, artist_names, artists_json, album_id, album_name,
      duration_sec, duration_text, artwork_url, artwork_thumb_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(video_id) DO UPDATE SET
      title = excluded.title,
      artist_names = excluded.artist_names,
      artists_json = excluded.artists_json,
      album_id = COALESCE(excluded.album_id, tracks.album_id),
      album_name = COALESCE(excluded.album_name, tracks.album_name),
      duration_sec = CASE WHEN excluded.duration_sec > 0 THEN excluded.duration_sec ELSE tracks.duration_sec END,
      duration_text = CASE WHEN excluded.duration_text != '0:00' THEN excluded.duration_text ELSE tracks.duration_text END,
      artwork_url = CASE WHEN excluded.artwork_url != '' THEN excluded.artwork_url ELSE tracks.artwork_url END,
      artwork_thumb_url = CASE WHEN excluded.artwork_thumb_url IS NOT NULL AND excluded.artwork_thumb_url != '' THEN excluded.artwork_thumb_url ELSE tracks.artwork_thumb_url END`,
    track.videoId,
    track.title,
    track.artistNames,
    JSON.stringify(track.artists),
    track.album?.id ?? null,
    track.album?.name ?? null,
    track.durationSec ?? 0,
    track.durationText ?? "0:00",
    track.artworkUrl ?? "",
    track.artworkThumbUrl ?? null,
  );
}
export async function upsertTrack(track: Track): Promise<void> {
  const db = await getDatabase();
  await upsertTrackWithDb(db, track);
}
export async function toggleTrackLike(track: Track): Promise<boolean> {
  await upsertTrack(track);
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ is_liked: number }>(
    `UPDATE tracks
     SET is_liked = 1 - is_liked,
         liked_at = CASE WHEN is_liked = 0 THEN ? ELSE NULL END
     WHERE video_id = ?
     RETURNING is_liked`,
    Date.now(),
    track.videoId,
  );
  return row?.is_liked === 1;
}
export async function getLikedTracksPage(
  limit = 50,
  offset = 0,
  sortMode: TrackSortMode = "recent",
): Promise<Track[]> {
  return queryTracks(
    `SELECT t.*
     FROM tracks t
     WHERE t.is_liked = 1
     ORDER BY ${trackOrderClause(sortMode, "t.liked_at")}
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
}
export async function getLikedIds(): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ video_id: string }>(
    "SELECT video_id FROM tracks WHERE is_liked = 1",
  );
  return new Set(rows.map((r) => r.video_id));
}
export async function getLikedCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    "SELECT COUNT(*) AS total FROM tracks WHERE is_liked = 1",
  );
  return row?.total ?? 0;
}
async function deleteByIdsInBatches(
  db: SQLite.SQLiteDatabase,
  table: "audio_cache" | "downloads",
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const chunkSize = 500;
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => "?").join(",");
      await db.runAsync(
        `DELETE FROM ${table} WHERE video_id IN (${placeholders})`,
        ...chunk,
      );
    }
  });
}
export async function recordPlayHistory(track: Track): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await upsertTrackWithDb(db, track);
    await db.runAsync(
      "INSERT INTO play_history (video_id, played_at) VALUES (?, ?)",
      track.videoId,
      Date.now(),
    );
    const countRow = await db.getFirstAsync<{ total: number }>(
      "SELECT COUNT(*) AS total FROM play_history",
    );
    if ((countRow?.total ?? 0) > MAX_HISTORY_ROWS) {
      await db.runAsync(
        `DELETE FROM play_history
         WHERE id NOT IN (SELECT id FROM play_history ORDER BY played_at DESC LIMIT ?)`,
        MAX_HISTORY_ROWS,
      );
    }
  });
}
export function getRecentHistory(limit = 30): Promise<Track[]> {
  return getHistoryPage(limit, 0);
}
export async function getHistoryPage(
  limit = 50,
  offset = 0,
  sortMode: TrackSortMode = "recent",
): Promise<Track[]> {
  if (sortMode === "recent") {
    return queryTracks(
      `SELECT t.*
       FROM (
         SELECT video_id, MAX(played_at) AS last_played, MAX(id) AS last_id
         FROM play_history
         GROUP BY video_id
         ORDER BY last_played DESC, last_id DESC
         LIMIT ? OFFSET ?
       ) h
       JOIN tracks t ON t.video_id = h.video_id
       ORDER BY h.last_played DESC, h.last_id DESC`,
      limit,
      offset,
    );
  }
  return queryTracks(
    `SELECT t.*, MAX(h.played_at) AS last_played
     FROM play_history h
     JOIN tracks t ON t.video_id = h.video_id
     GROUP BY t.video_id
     ORDER BY ${trackOrderClause(sortMode, "last_played")}
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
}
export async function getHistoryCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    "SELECT COUNT(DISTINCT video_id) AS total FROM play_history",
  );
  return row?.total ?? 0;
}
export async function renameLocalPlaylist(
  playlistId: number,
  name: string,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE playlists SET name = ? WHERE id = ?",
    name.trim(),
    playlistId,
  );
}
export type AudioCacheEntry = {
  videoId: string;
  relPath: string;
  mimeType: string;
  sizeBytes: number;
  cachedAt: number;
  lastPlayedAt: number;
};
type AudioCacheRow = {
  video_id: string;
  rel_path: string;
  mime_type: string;
  size_bytes: number;
  cached_at: number;
  last_played_at: number;
};
function rowToAudioCache(row: AudioCacheRow): AudioCacheEntry {
  return {
    videoId: row.video_id,
    relPath: row.rel_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    cachedAt: row.cached_at,
    lastPlayedAt: row.last_played_at,
  };
}
export async function upsertAudioCacheEntry(
  entry: AudioCacheEntry,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO audio_cache (video_id, rel_path, mime_type, size_bytes, cached_at, last_played_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       rel_path = excluded.rel_path,
       mime_type = excluded.mime_type,
       size_bytes = excluded.size_bytes,
       cached_at = excluded.cached_at,
       last_played_at = excluded.last_played_at`,
    entry.videoId,
    entry.relPath,
    entry.mimeType,
    entry.sizeBytes,
    entry.cachedAt,
    entry.lastPlayedAt,
  );
}
export async function getAudioCacheEntry(
  videoId: string,
): Promise<AudioCacheEntry | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<AudioCacheRow>(
    "SELECT * FROM audio_cache WHERE video_id = ?",
    videoId,
  );
  return row ? rowToAudioCache(row) : null;
}
export async function getAudioCacheEntries(): Promise<AudioCacheEntry[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<AudioCacheRow>(
    "SELECT * FROM audio_cache ORDER BY last_played_at DESC",
  );
  return rows.map(rowToAudioCache);
}
export async function touchAudioCacheEntry(
  videoId: string,
  at = Date.now(),
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE audio_cache SET last_played_at = ? WHERE video_id = ?",
    at,
    videoId,
  );
}
export async function deleteAudioCacheEntry(videoId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM audio_cache WHERE video_id = ?", videoId);
}
export async function deleteAudioCacheEntries(
  videoIds: string[],
): Promise<void> {
  if (videoIds.length === 0) return;
  const db = await getDatabase();
  await deleteByIdsInBatches(db, "audio_cache", videoIds);
}
export async function clearAllAudioCacheEntries(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM audio_cache");
}
export async function pruneInvalidAudioCache(): Promise<boolean> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    video_id: string;
    rel_path: string;
  }>("SELECT video_id, rel_path FROM audio_cache");
  const invalidIds: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    await yieldIfNeeded(i);
    const row = rows[i];
    if (!isValidAudioFile(new File(Paths.document, row.rel_path)))
      invalidIds.push(row.video_id);
  }
  if (invalidIds.length === 0) return false;
  await deleteByIdsInBatches(db, "audio_cache", invalidIds);
  return true;
}
export async function getCachedOnlyTracksWithPaths(): Promise<
  { track: Track; relPath: string }[]
> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow & { rel_path: string }>(
    `SELECT t.*, c.rel_path
     FROM audio_cache c
     JOIN tracks t ON t.video_id = c.video_id
     LEFT JOIN downloads d ON d.video_id = c.video_id AND d.status = 'completed'
     WHERE d.video_id IS NULL
     ORDER BY c.last_played_at DESC, c.cached_at DESC`,
  );
  return rows.map((row) => ({ track: rowToTrack(row), relPath: row.rel_path }));
}
export async function getAudioCacheStats(): Promise<{
  files: number;
  bytes: number;
}> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ files: number; bytes: number }>(
    "SELECT COUNT(*) AS files, COALESCE(SUM(size_bytes), 0) AS bytes FROM audio_cache",
  );
  return { files: row?.files ?? 0, bytes: row?.bytes ?? 0 };
}
export async function getCachedTracksPage(
  limit = 50,
  offset = 0,
  sortMode: TrackSortMode = "recent",
): Promise<Track[]> {
  return queryTracks(
    `SELECT t.*
     FROM audio_cache c
     JOIN tracks t ON t.video_id = c.video_id
     ORDER BY ${trackOrderClause(sortMode, "c.last_played_at")}, c.cached_at DESC
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
}
export async function getCachedTracksCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM audio_cache c
     JOIN tracks t ON t.video_id = c.video_id`,
  );
  return row?.total ?? 0;
}
export async function createLocalPlaylist(name: string): Promise<number> {
  const db = await getDatabase();
  const result = await db.runAsync(
    "INSERT INTO playlists (name, created_at) VALUES (?, ?)",
    name.trim(),
    Date.now(),
  );
  return result.lastInsertRowId;
}
export async function deleteLocalPlaylist(playlistId: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM playlists WHERE id = ?", playlistId);
}
export async function getLocalPlaylists(): Promise<LocalPlaylist[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    name: string;
    track_count: number;
    first_artwork: string | null;
  }>(
    `SELECT p.id,
      p.name,
      COUNT(pt.video_id) AS track_count,
      (SELECT t.artwork_url FROM playlist_tracks pt2 JOIN tracks t ON t.video_id = pt2.video_id WHERE pt2.playlist_id = p.id ORDER BY pt2.position ASC LIMIT 1) AS first_artwork
     FROM playlists p
     LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
     GROUP BY p.id
     ORDER BY p.created_at DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    artworkUrl: r.first_artwork,
    trackCount: r.track_count,
  }));
}
export async function addTrackToLocalPlaylist(
  playlistId: number,
  track: Track,
): Promise<void> {
  await upsertTrack(track);
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR IGNORE INTO playlist_tracks (playlist_id, video_id, position, added_at)
     SELECT ?, ?, COALESCE(MAX(position), -1) + 1, ?
     FROM playlist_tracks
     WHERE playlist_id = ?`,
    playlistId,
    track.videoId,
    Date.now(),
    playlistId,
  );
}
export async function removeTrackFromLocalPlaylist(
  playlistId: number,
  videoId: string,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "DELETE FROM playlist_tracks WHERE playlist_id = ? AND video_id = ?",
    playlistId,
    videoId,
  );
}
export async function getLocalPlaylistTracks(
  playlistId: number,
): Promise<Track[]> {
  return queryTracks(
    `SELECT t.*
     FROM playlist_tracks pt
     JOIN tracks t ON t.video_id = pt.video_id
     WHERE pt.playlist_id = ?
     ORDER BY pt.position ASC`,
    playlistId,
  );
}
export async function saveDownloadRecord(record: {
  videoId: string;
  localUri: string;
  mimeType: string;
  sizeBytes: number;
  status: "downloading" | "completed";
  progress: number;
  downloadedAt: number;
}): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO downloads (video_id, local_uri, mime_type, size_bytes, status, progress, downloaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(video_id) DO UPDATE SET
       local_uri = excluded.local_uri,
       mime_type = excluded.mime_type,
       size_bytes = excluded.size_bytes,
       status = excluded.status,
       progress = excluded.progress,
       downloaded_at = excluded.downloaded_at`,
    record.videoId,
    record.localUri,
    record.mimeType,
    record.sizeBytes,
    record.status,
    record.progress,
    record.downloadedAt,
  );
}
export async function deleteDownloadRecord(videoId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM downloads WHERE video_id = ?", videoId);
}
export async function clearAllDownloadsRecords(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM downloads");
}
export async function cleanupStaleDownloads(
  olderThanMs?: number,
  activeIds?: ReadonlySet<string>,
): Promise<boolean> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    video_id: string;
    local_uri: string;
    status: string;
    downloaded_at: number;
  }>("SELECT video_id, local_uri, status, downloaded_at FROM downloads");
  const deleteIds: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    await yieldIfNeeded(i);
    const row = rows[i];
    if (row.status !== "completed") {
      if (
        activeIds?.has(row.video_id) ||
        (typeof olderThanMs === "number" && row.downloaded_at >= olderThanMs)
      )
        continue;
      deleteIds.push(row.video_id);
      if (row.local_uri) {
        try {
          safeDeleteFile(new File(row.local_uri));
        } catch {}
      }
      continue;
    }
    let valid = false;
    if (row.local_uri) {
      try {
        valid = isValidAudioFile(new File(row.local_uri), 0);
      } catch {}
    }
    if (!valid) deleteIds.push(row.video_id);
  }
  if (deleteIds.length === 0) return false;
  await deleteByIdsInBatches(db, "downloads", deleteIds);
  return true;
}
export async function getDownloadedIds(): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ video_id: string }>(
    "SELECT video_id FROM downloads WHERE status = 'completed'",
  );
  return new Set(rows.map((r) => r.video_id));
}
export async function getDownloadedCount(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    "SELECT COUNT(*) AS total FROM downloads WHERE status = 'completed'",
  );
  return row?.total ?? 0;
}
export async function getDownloadedTracksPage(
  limit = 50,
  offset = 0,
  sortMode: TrackSortMode = "recent",
): Promise<Track[]> {
  return queryTracks(
    `SELECT t.*
     FROM downloads d
     JOIN tracks t ON t.video_id = d.video_id
     WHERE d.status = 'completed'
     ORDER BY ${trackOrderClause(sortMode, "d.downloaded_at")}
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
}
export async function getRecentDownloads(
  limit = 10,
): Promise<(Track & { download: DownloadRecord })[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<
    TrackRow & {
      local_uri: string;
      size_bytes: number;
      downloaded_at: number;
    }
  >(
    `SELECT t.*, d.local_uri, d.size_bytes, d.downloaded_at
     FROM downloads d
     JOIN tracks t ON t.video_id = d.video_id
     WHERE d.status = 'completed'
     ORDER BY d.downloaded_at DESC
     LIMIT ?`,
    limit,
  );
  return rows.map((row) => ({
    ...rowToTrack(row),
    download: {
      videoId: row.video_id,
      localUri: row.local_uri,
      sizeBytes: row.size_bytes,
      downloadedAt: row.downloaded_at,
    },
  }));
}
export async function getKnownTrackIds(): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ video_id: string }>(
    `SELECT video_id FROM tracks WHERE is_liked = 1
     UNION
     SELECT video_id FROM downloads WHERE status = 'completed'
     UNION
     SELECT DISTINCT video_id FROM play_history`,
  );
  return new Set(rows.map((r) => r.video_id));
}
export async function getTasteSeeds(): Promise<{
  followedArtists: FollowedArtist[];
  likedTracks: Track[];
  recentHistory: Track[];
}> {
  const [followedArtists, likedTracks, recentHistory] = await Promise.all([
    getFollowedArtists(),
    getLikedTracksPage(20, 0, "recent"),
    getHistoryPage(25, 0, "recent"),
  ]);
  return { followedArtists, likedTracks, recentHistory };
}
let libraryToggleChain: Promise<unknown> = Promise.resolve();
function runToggle<T>(work: () => Promise<T>): Promise<T> {
  const next = libraryToggleChain.then(work, work);
  libraryToggleChain = next.catch(() => undefined);
  return next;
}
export async function toggleSavedCollection(
  item: Omit<SavedCollection, "savedAt">,
): Promise<boolean> {
  return runToggle(async () => {
    const db = await getDatabase();
    const removed = await db.runAsync(
      "DELETE FROM saved_collections WHERE kind = ? AND id = ?",
      item.kind,
      item.id,
    );
    if (removed.changes > 0) return false;
    await db.runAsync(
      `INSERT OR REPLACE INTO saved_collections (id, kind, title, subtitle, artwork_url, saved_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      item.id,
      item.kind,
      item.title,
      item.subtitle,
      item.artworkUrl,
      Date.now(),
    );
    return true;
  });
}
export async function getSavedCollections(): Promise<SavedCollection[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    kind: "album" | "playlist";
    title: string;
    subtitle: string;
    artwork_url: string;
    saved_at: number;
  }>(
    `SELECT id, kind, title, subtitle, artwork_url, saved_at
     FROM saved_collections
     ORDER BY saved_at DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    subtitle: r.subtitle,
    artworkUrl: r.artwork_url,
    savedAt: r.saved_at,
  }));
}
export async function toggleFollowedArtist(
  artist: Omit<FollowedArtist, "followedAt">,
): Promise<boolean> {
  return runToggle(async () => {
    const db = await getDatabase();
    const removed = await db.runAsync(
      "DELETE FROM followed_artists WHERE artist_id = ?",
      artist.artistId,
    );
    if (removed.changes > 0) return false;
    await db.runAsync(
      `INSERT OR REPLACE INTO followed_artists (artist_id, name, subtitle, artwork_url, followed_at)
       VALUES (?, ?, ?, ?, ?)`,
      artist.artistId,
      artist.name,
      artist.subtitle,
      artist.artworkUrl,
      Date.now(),
    );
    return true;
  });
}
export async function getFollowedArtists(): Promise<FollowedArtist[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    artist_id: string;
    name: string;
    subtitle: string;
    artwork_url: string;
    followed_at: number;
  }>(
    `SELECT artist_id, name, subtitle, artwork_url, followed_at
     FROM followed_artists
     ORDER BY followed_at DESC`,
  );
  return rows.map((r) => ({
    artistId: r.artist_id,
    name: r.name,
    subtitle: r.subtitle,
    artworkUrl: r.artwork_url,
    followedAt: r.followed_at,
  }));
}
export async function getDownloadedTracks(): Promise<
  (Track & { download: DownloadRecord })[]
> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<
    TrackRow & {
      local_uri: string;
      size_bytes: number;
      downloaded_at: number;
    }
  >(
    `SELECT t.*, d.local_uri, d.size_bytes, d.downloaded_at
     FROM downloads d
     JOIN tracks t ON t.video_id = d.video_id
     WHERE d.status = 'completed'
     ORDER BY d.downloaded_at DESC`,
  );
  return rows.map((row) => ({
    ...rowToTrack(row),
    download: {
      videoId: row.video_id,
      localUri: row.local_uri,
      sizeBytes: row.size_bytes,
      downloadedAt: row.downloaded_at,
    },
  }));
}
export async function getLocalDownloadUri(
  videoId: string,
): Promise<string | null> {
  try {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ local_uri: string }>(
      "SELECT local_uri FROM downloads WHERE video_id = ? AND status = 'completed'",
      videoId,
    );
    if (!row?.local_uri) return null;
    const file = new File(row.local_uri);
    if (isValidAudioFile(file, 0)) return row.local_uri;
    await db
      .runAsync(
        "DELETE FROM downloads WHERE video_id = ? AND status = 'completed'",
        videoId,
      )
      .catch(() => {});
    return null;
  } catch {
    return null;
  }
}
