import type { AudioTrack } from "@/contexts";
import { getMusicDatabase } from "@/services/music/musicDatabase";

export type PlaybackEvent = {
  id: string;
  uri: string;
  title: string;
  artist: string | null;
  album: string | null;
  artwork: string | null;
  startedAt: number;
  endedAt: number | null;
  listenedSeconds: number;
  endReason: string | null;
  completed: boolean;
};

export type PlaybackAggregate = {
  uri: string;
  title: string;
  artist: string | null;
  artwork: string | null;
  playCount: number;
  listenedSeconds: number;
  completedCount: number;
};

export type ArtistAggregate = {
  artist: string;
  playCount: number;
  listenedSeconds: number;
};

export type DailyListening = {
  date: string;
  listenedSeconds: number;
};

type PlaybackEventRow = {
  id: string;
  track_uri: string;
  title: string;
  artist: string | null;
  album: string | null;
  artwork: string | null;
  started_at: number;
  ended_at: number | null;
  listened_seconds: number;
  end_reason: string | null;
  completed: number;
};

type AggregateRow = {
  track_uri: string;
  title: string;
  artist: string | null;
  artwork: string | null;
  play_count: number;
  listened_seconds: number;
  completed_count: number;
};

type ListeningSummaryRow = {
  play_count: number;
  track_count: number;
  listened_seconds: number;
  completed_count: number;
};

export type PlaybackSummary = {
  playCount: number;
  trackCount: number;
  listenedSeconds: number;
  completedCount: number;
};

export type TrackPlaybackDetails = {
  playCount: number;
  lastPlayedAt: number | null;
};

export async function getTrackPlaybackDetails(
  uri: string,
): Promise<TrackPlaybackDetails> {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<{
    play_count: number;
    last_played_at: number | null;
  }>(
    `SELECT COUNT(*) AS play_count, MAX(started_at) AS last_played_at
     FROM music_play_events
     WHERE track_uri = ?`,
    uri,
  );
  return {
    playCount: row?.play_count ?? 0,
    lastPlayedAt: row?.last_played_at ?? null,
  };
}

const mapEvent = (row: PlaybackEventRow): PlaybackEvent => ({
  id: row.id,
  uri: row.track_uri,
  title: row.title,
  artist: row.artist,
  album: row.album,
  artwork: row.artwork,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  listenedSeconds: row.listened_seconds,
  endReason: row.end_reason,
  completed: row.completed === 1,
});

export async function createPlaybackEvent(
  id: string,
  track: AudioTrack,
  startedAt: number,
): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync(
    `INSERT INTO music_play_events
      (id, track_uri, title, artist, album, artwork, started_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    track.uri,
    track.title?.trim() || track.uri.split("/").pop() || track.uri,
    track.artist ?? null,
    track.album ?? null,
    track.artwork ?? null,
    startedAt,
  );
}

export async function addPlaybackTime(
  id: string,
  seconds: number,
): Promise<void> {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const database = await getMusicDatabase();
  await database.runAsync(
    "UPDATE music_play_events SET listened_seconds = listened_seconds + ? WHERE id = ?",
    seconds,
    id,
  );
}

export async function finishPlaybackEvent(
  id: string,
  endedAt: number,
  reason: "completed" | "skipped" | "paused" | "stopped",
): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync(
    "UPDATE music_play_events SET ended_at = ?, end_reason = ?, completed = ? WHERE id = ?",
    endedAt,
    reason,
    reason === "completed" ? 1 : 0,
    id,
  );
}

export async function getPlaybackEvents(
  since: number,
  limit = 1000,
  until?: number,
): Promise<PlaybackEvent[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<PlaybackEventRow>(
    `SELECT id, track_uri, title, artist, album, artwork, started_at, ended_at,
       listened_seconds, end_reason, completed
     FROM music_play_events
     WHERE started_at >= ? ${until === undefined ? "" : "AND started_at < ?"}
     ORDER BY started_at DESC
     LIMIT ?`,
    ...(until === undefined ? [since, limit] : [since, until, limit]),
  );
  return rows.map(mapEvent);
}

export async function getPlaybackSummary(
  since: number,
  until?: number,
): Promise<PlaybackSummary> {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<ListeningSummaryRow>(
    `SELECT COUNT(*) AS play_count,
       COUNT(DISTINCT track_uri) AS track_count,
       COALESCE(SUM(listened_seconds), 0) AS listened_seconds,
       COALESCE(SUM(completed), 0) AS completed_count
     FROM music_play_events
     WHERE started_at >= ? ${until === undefined ? "" : "AND started_at < ?"}`,
    ...(until === undefined ? [since] : [since, until]),
  );
  return {
    playCount: row?.play_count ?? 0,
    trackCount: row?.track_count ?? 0,
    listenedSeconds: row?.listened_seconds ?? 0,
    completedCount: row?.completed_count ?? 0,
  };
}

export async function getTopPlayedTracks(
  since: number,
  limit = 10,
  until?: number,
): Promise<PlaybackAggregate[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<AggregateRow>(
    `SELECT track_uri, MAX(title) AS title, MAX(artist) AS artist,
       MAX(artwork) AS artwork, COUNT(*) AS play_count,
       SUM(listened_seconds) AS listened_seconds,
       SUM(completed) AS completed_count
     FROM music_play_events
     WHERE started_at >= ? ${until === undefined ? "" : "AND started_at < ?"}
     GROUP BY track_uri
     ORDER BY play_count DESC, listened_seconds DESC
     LIMIT ?`,
    ...(until === undefined ? [since, limit] : [since, until, limit]),
  );
  return rows.map((row) => ({
    uri: row.track_uri,
    title: row.title,
    artist: row.artist,
    artwork: row.artwork,
    playCount: row.play_count,
    listenedSeconds: row.listened_seconds,
    completedCount: row.completed_count,
  }));
}

export async function getTopArtists(
  since: number,
  limit = 10,
  until?: number,
): Promise<ArtistAggregate[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<{
    artist: string;
    play_count: number;
    listened_seconds: number;
  }>(
    `SELECT artist, COUNT(*) AS play_count,
       SUM(listened_seconds) AS listened_seconds
     FROM music_play_events
     WHERE started_at >= ? ${until === undefined ? "" : "AND started_at < ?"}
       AND artist IS NOT NULL AND TRIM(artist) != ''
     GROUP BY artist COLLATE NOCASE
     ORDER BY play_count DESC, listened_seconds DESC
     LIMIT ?`,
    ...(until === undefined ? [since, limit] : [since, until, limit]),
  );
  return rows.map((row) => ({
    artist: row.artist,
    playCount: row.play_count,
    listenedSeconds: row.listened_seconds,
  }));
}

export async function getDailyListening(
  since: number,
  until?: number,
): Promise<DailyListening[]> {
  const events = await getPlaybackEvents(since, 10000, until);
  const days = new Map<string, number>();
  for (const event of events) {
    const date = new Date(event.startedAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    days.set(key, (days.get(key) ?? 0) + event.listenedSeconds);
  }
  return [...days.entries()]
    .map(([date, listenedSeconds]) => ({ date, listenedSeconds }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function getAllPlaybackEvents(): Promise<PlaybackEvent[]> {
  return getPlaybackEvents(0, 10000);
}

export async function clearPlaybackHistory(): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync("DELETE FROM music_play_events");
}
