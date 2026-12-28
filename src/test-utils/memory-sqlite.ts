import { Database } from "bun:sqlite";
type SqlParam = string | number | null | boolean;
const openDatabases: Database[] = [];
function normalizeParams(params: SqlParam[]): (string | number | null)[] {
  return params.map((p) => (typeof p === "boolean" ? (p ? 1 : 0) : p));
}
export function openDatabaseAsync(_name: string): Promise<unknown> {
  const db = new Database(":memory:");
  openDatabases.push(db);
  const adapter = {
    execAsync: async (source: string): Promise<void> => {
      db.run(source);
    },
    runAsync: async (
      source: string,
      ...params: SqlParam[]
    ): Promise<{ lastInsertRowId: number; changes: number }> => {
      const res = db.prepare(source).run(...normalizeParams(params));
      return {
        lastInsertRowId: Number(res.lastInsertRowid),
        changes: Number(res.changes),
      };
    },
    getFirstAsync: async <T>(
      source: string,
      ...params: SqlParam[]
    ): Promise<T | null> => {
      const rows = db.prepare(source).all(...normalizeParams(params));
      return (rows[0] as T | undefined) ?? null;
    },
    getAllAsync: async <T>(
      source: string,
      ...params: SqlParam[]
    ): Promise<T[]> => {
      return db.prepare(source).all(...normalizeParams(params)) as T[];
    },
    withTransactionAsync: async (task: () => Promise<void>): Promise<void> => {
      db.run("BEGIN");
      try {
        await task();
        db.run("COMMIT");
      } catch (err) {
        db.run("ROLLBACK");
        throw err;
      }
    },
  };
  return Promise.resolve(adapter);
}
export function memSqliteReset(): void {
  for (const db of openDatabases) {
    for (const table of [
      "downloads",
      "audio_cache",
      "playlist_tracks",
      "playlists",
      "play_history",
      "saved_collections",
      "followed_artists",
      "tracks",
    ]) {
      try {
        db.run(`DELETE FROM ${table}`);
      } catch {}
    }
  }
}
