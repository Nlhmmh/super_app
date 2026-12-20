import { retryableInitialization } from "@/services/retryableInitialization";
import { openDatabaseAsync } from "expo-sqlite";

const openDatabase = retryableInitialization(() =>
  openDatabaseAsync("music-library.db"),
);

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS music_playlists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    cover_uri TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music_playlist_tracks (
    playlist_id TEXT NOT NULL,
    track_uri TEXT NOT NULL,
    position INTEGER NOT NULL,
    title TEXT NOT NULL,
    artist TEXT,
    album TEXT,
    artwork TEXT,
    duration REAL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, track_uri),
    FOREIGN KEY (playlist_id) REFERENCES music_playlists(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS music_playlist_tracks_order
    ON music_playlist_tracks(playlist_id, position);
  CREATE TABLE IF NOT EXISTS music_play_events (
    id TEXT PRIMARY KEY NOT NULL,
    track_uri TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT,
    album TEXT,
    artwork TEXT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    listened_seconds REAL NOT NULL DEFAULT 0,
    end_reason TEXT,
    completed INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS music_play_events_started
    ON music_play_events(started_at DESC);
  CREATE INDEX IF NOT EXISTS music_play_events_track
    ON music_play_events(track_uri, started_at DESC);
  CREATE TABLE IF NOT EXISTS music_smart_playlists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    criteria_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music_metadata_overrides (
    track_uri TEXT PRIMARY KEY NOT NULL,
    original_title TEXT,
    original_artist TEXT,
    original_album TEXT,
    override_title TEXT,
    override_artist TEXT,
    override_album TEXT,
    metadata_source TEXT NOT NULL,
    model_id TEXT,
    input_fingerprint TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music_tagging_records (
    id TEXT PRIMARY KEY NOT NULL,
    track_uri TEXT NOT NULL,
    model_id TEXT,
    status TEXT NOT NULL,
    input_fingerprint TEXT NOT NULL,
    suggested_title TEXT,
    suggested_artist TEXT,
    suggested_album TEXT,
    confidence_json TEXT,
    error_code TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS music_tagging_records_track
    ON music_tagging_records(track_uri, updated_at DESC);
  CREATE INDEX IF NOT EXISTS music_tagging_records_status
    ON music_tagging_records(status, updated_at DESC);
`;

export const getMusicDatabase = retryableInitialization(async () => {
  const database = await openDatabase();
  await database.execAsync(SCHEMA);
  return database;
});
