import { File, Paths } from "expo-file-system";
import * as SQLite from "expo-sqlite";
import type { DownloadRecord, LocalPlaylist, Track } from "@/types/music";
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
const MAX_HISTORY_ROWS = 250;
const SCHEMA_VERSION = 1;
const DB_BACKUP_NAME = "playpal-db-backup.sqlite";
const AUDIO_CACHE_SQL = `
CREATE TABLE IF NOT EXISTS audio_cache (
  video_id TEXT PRIMARY KEY NOT NULL,
  rel_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/mp4',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  cached_at INTEGER NOT NULL,
  last_played_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audio_cache_last_played ON audio_cache(last_played_at DESC);
`;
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
  description TEXT,
  artwork_url TEXT,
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
CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
CREATE INDEX IF NOT EXISTS idx_playlist_tracks_order ON playlist_tracks(playlist_id, position);
CREATE INDEX IF NOT EXISTS idx_tracks_liked ON tracks(is_liked, liked_at DESC);
${AUDIO_CACHE_SQL}`;
function deleteDbBackup(): void {
  try {
    const backup = new File(Paths.document, DB_BACKUP_NAME);
    if (backup.exists) backup.delete();
  } catch {}
}
async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  const version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;
  if (version === 0) {
    try {
      const backup = new File(Paths.document, DB_BACKUP_NAME);
      if (backup.exists) backup.delete();
      await db.execAsync(`VACUUM INTO '${backup.uri.replace(/'/g, "''")}'`);
    } catch {}
  }
  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync(AUDIO_CACHE_SQL);
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
    deleteDbBackup();
  } catch (err) {
    console.warn("PlayPal DB migration failed", err);
  }
}
async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync("playpal.db");
      await db.execAsync(SCHEMA_SQL);
      await runMigrations(db);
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
  is_liked: number;
  local_uri?: string | null;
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
    isLiked: row.is_liked === 1,
    localFileUri: row.local_uri ?? undefined,
  };
}
export async function upsertTrack(track: Track): Promise<void> {
  const db = await getDatabase();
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
      artwork_thumb_url = COALESCE(excluded.artwork_thumb_url, tracks.artwork_thumb_url)`,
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
export async function toggleTrackLike(track: Track): Promise<boolean> {
  await upsertTrack(track);
  const db = await getDatabase();
  const current = await db.getFirstAsync<{ is_liked: number }>(
    "SELECT is_liked FROM tracks WHERE video_id = ?",
    track.videoId,
  );
  const nextLiked = current?.is_liked === 1 ? 0 : 1;
  await db.runAsync(
    "UPDATE tracks SET is_liked = ?, liked_at = ? WHERE video_id = ?",
    nextLiked,
    nextLiked === 1 ? Date.now() : null,
    track.videoId,
  );
  return nextLiked === 1;
}
export async function getLikedTracks(): Promise<Track[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.*, d.local_uri
     FROM tracks t
     LEFT JOIN downloads d ON d.video_id = t.video_id AND d.status = 'completed'
     WHERE t.is_liked = 1
     ORDER BY t.liked_at DESC`,
  );
  return rows.map(rowToTrack);
}
export async function recordPlayHistory(track: Track): Promise<void> {
  await upsertTrack(track);
  const db = await getDatabase();
  await db.runAsync(
    "INSERT INTO play_history (video_id, played_at) VALUES (?, ?)",
    track.videoId,
    Date.now(),
  );
  await db.runAsync(
    `DELETE FROM play_history
     WHERE id NOT IN (SELECT id FROM play_history ORDER BY played_at DESC LIMIT ?)`,
    MAX_HISTORY_ROWS,
  );
}
export function getRecentHistory(limit = 30): Promise<Track[]> {
  return getHistoryPage(limit, 0);
}
export async function getHistoryPage(limit = 50, offset = 0): Promise<Track[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.*, d.local_uri, MAX(h.played_at) AS last_played
     FROM play_history h
     JOIN tracks t ON t.video_id = h.video_id
     LEFT JOIN downloads d ON d.video_id = t.video_id AND d.status = 'completed'
     GROUP BY t.video_id
     ORDER BY last_played DESC
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
  return rows.map(rowToTrack);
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
  pinned: boolean;
  cachedAt: number;
  lastPlayedAt: number;
};
type AudioCacheRow = {
  video_id: string;
  rel_path: string;
  mime_type: string;
  size_bytes: number;
  pinned: number;
  cached_at: number;
  last_played_at: number;
};
function rowToAudioCache(row: AudioCacheRow): AudioCacheEntry {
  return {
    videoId: row.video_id,
    relPath: row.rel_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    pinned: row.pinned === 1,
    cachedAt: row.cached_at,
    lastPlayedAt: row.last_played_at,
  };
}
export async function upsertAudioCacheEntry(
  entry: AudioCacheEntry,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO audio_cache (video_id, rel_path, mime_type, size_bytes, pinned, cached_at, last_played_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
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
    entry.pinned ? 1 : 0,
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
export async function setAudioCachePinned(
  videoId: string,
  pinned: boolean,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE audio_cache SET pinned = ? WHERE video_id = ?",
    pinned ? 1 : 0,
    videoId,
  );
}
export async function deleteAudioCacheEntry(videoId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM audio_cache WHERE video_id = ?", videoId);
}
export async function getCachedTracksPage(
  limit = 50,
  offset = 0,
): Promise<Track[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.*, d.local_uri
     FROM audio_cache c
     JOIN tracks t ON t.video_id = c.video_id
     LEFT JOIN downloads d ON d.video_id = t.video_id AND d.status = 'completed'
     ORDER BY c.last_played_at DESC, c.cached_at DESC
     LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
  return rows.map(rowToTrack);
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
export async function createLocalPlaylist(
  name: string,
  description?: string,
): Promise<number> {
  const db = await getDatabase();
  const result = await db.runAsync(
    "INSERT INTO playlists (name, description, created_at) VALUES (?, ?, ?)",
    name.trim(),
    description?.trim() ?? null,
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
    description: string | null;
    artwork_url: string | null;
    created_at: number;
    track_count: number;
    first_artwork: string | null;
  }>(
    `SELECT p.*,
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
    description: r.description,
    artworkUrl: r.artwork_url || r.first_artwork,
    trackCount: r.track_count,
    createdAt: r.created_at,
  }));
}
export async function addTrackToLocalPlaylist(
  playlistId: number,
  track: Track,
): Promise<void> {
  await upsertTrack(track);
  const db = await getDatabase();
  const posRow = await db.getFirstAsync<{ max_pos: number | null }>(
    "SELECT MAX(position) AS max_pos FROM playlist_tracks WHERE playlist_id = ?",
    playlistId,
  );
  const nextPos = (posRow?.max_pos ?? -1) + 1;
  await db.runAsync(
    `INSERT OR IGNORE INTO playlist_tracks (playlist_id, video_id, position, added_at)
     VALUES (?, ?, ?, ?)`,
    playlistId,
    track.videoId,
    nextPos,
    Date.now(),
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
  const db = await getDatabase();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.*, d.local_uri
     FROM playlist_tracks pt
     JOIN tracks t ON t.video_id = pt.video_id
     LEFT JOIN downloads d ON d.video_id = t.video_id AND d.status = 'completed'
     WHERE pt.playlist_id = ?
     ORDER BY pt.position ASC`,
    playlistId,
  );
  return rows.map(rowToTrack);
}
export async function saveDownloadRecord(
  record: DownloadRecord,
): Promise<void> {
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
export async function getDownloadedTracks(): Promise<
  (Track & { download: DownloadRecord })[]
> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<
    TrackRow & {
      local_uri: string;
      mime_type: string;
      size_bytes: number;
      status: DownloadRecord["status"];
      progress: number;
      downloaded_at: number;
    }
  >(
    `SELECT t.*, d.local_uri, d.mime_type, d.size_bytes, d.status, d.progress, d.downloaded_at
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
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      status: row.status,
      progress: row.progress,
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
    return file.exists ? row.local_uri : null;
  } catch {
    return null;
  }
}
