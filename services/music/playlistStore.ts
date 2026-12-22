import type { AudioTrack } from "@/contexts";
import { getMusicDatabase } from "@/services/music/musicDatabase";

export type Playlist = {
  id: string;
  name: string;
  coverUri: string | null;
  createdAt: number;
  updatedAt: number;
  trackCount: number;
  duration: number;
};

export type PlaylistTrack = AudioTrack & {
  playlistId: string;
  position: number;
  addedAt: number;
};

type PlaylistRow = {
  id: string;
  name: string;
  cover_uri: string | null;
  created_at: number;
  updated_at: number;
  track_count: number;
  duration: number;
};

type PlaylistTrackRow = {
  playlist_id: string;
  track_uri: string;
  position: number;
  title: string;
  artist: string | null;
  album: string | null;
  artwork: string | null;
  duration: number | null;
  added_at: number;
};

const createId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const mapPlaylist = (row: PlaylistRow): Playlist => ({
  id: row.id,
  name: row.name,
  coverUri: row.cover_uri,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  trackCount: row.track_count,
  duration: row.duration,
});

const mapPlaylistTrack = (row: PlaylistTrackRow): PlaylistTrack => ({
  playlistId: row.playlist_id,
  uri: row.track_uri,
  position: row.position,
  title: row.title,
  artist: row.artist ?? undefined,
  album: row.album ?? undefined,
  artwork: row.artwork ?? undefined,
  duration: row.duration ?? undefined,
  addedAt: row.added_at,
  kind: "music",
});

export async function listPlaylists(): Promise<Playlist[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<PlaylistRow>(
    `SELECT p.id, p.name, p.cover_uri, p.created_at, p.updated_at,
       COUNT(pt.track_uri) AS track_count,
       COALESCE(SUM(pt.duration), 0) AS duration
     FROM music_playlists p
     LEFT JOIN music_playlist_tracks pt ON pt.playlist_id = p.id
     GROUP BY p.id
     ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC`,
  );
  return rows.map(mapPlaylist);
}

/** Number of saved playlists (single-row query, for summaries such as Home). */
export async function countPlaylists(): Promise<number> {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM music_playlists",
  );
  return row?.count ?? 0;
}

export async function getPlaylist(id: string): Promise<Playlist | null> {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<PlaylistRow>(
    `SELECT p.id, p.name, p.cover_uri, p.created_at, p.updated_at,
       COUNT(pt.track_uri) AS track_count,
       COALESCE(SUM(pt.duration), 0) AS duration
     FROM music_playlists p
     LEFT JOIN music_playlist_tracks pt ON pt.playlist_id = p.id
     WHERE p.id = ?
     GROUP BY p.id`,
    id,
  );
  return row ? mapPlaylist(row) : null;
}

export async function getPlaylistTracks(
  playlistId: string,
): Promise<PlaylistTrack[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<PlaylistTrackRow>(
    `SELECT playlist_id, track_uri, position, title, artist, album, artwork,
       duration, added_at
     FROM music_playlist_tracks
     WHERE playlist_id = ?
     ORDER BY position ASC`,
    playlistId,
  );
  return rows.map(mapPlaylistTrack);
}

export async function createPlaylist(name: string): Promise<string> {
  const database = await getMusicDatabase();
  const id = createId();
  const now = Date.now();
  await database.runAsync(
    "INSERT INTO music_playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
    id,
    name.trim(),
    now,
    now,
  );
  return id;
}

export async function createPlaylistWithTracks(
  name: string,
  tracks: AudioTrack[],
): Promise<string> {
  const database = await getMusicDatabase();
  const id = createId();
  const now = Date.now();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      "INSERT INTO music_playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      id,
      name.trim(),
      now,
      now,
    );
    for (const [position, track] of tracks.entries()) {
      await transaction.runAsync(
        `INSERT INTO music_playlist_tracks
          (playlist_id, track_uri, position, title, artist, album, artwork, duration, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        track.uri,
        position,
        track.title?.trim() || track.uri.split("/").pop() || track.uri,
        track.artist ?? null,
        track.album ?? null,
        track.artwork ?? null,
        typeof track.duration === "number" ? track.duration : null,
        now,
      );
    }
  });
  return id;
}

export async function renamePlaylist(
  playlistId: string,
  name: string,
): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync(
    "UPDATE music_playlists SET name = ?, updated_at = ? WHERE id = ?",
    name.trim(),
    Date.now(),
    playlistId,
  );
}

export async function duplicatePlaylist(
  playlistId: string,
  copyName: string,
): Promise<string> {
  const database = await getMusicDatabase();
  const id = createId();
  const now = Date.now();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    const source = await transaction.getFirstAsync<{
      name: string;
      cover_uri: string | null;
    }>("SELECT name, cover_uri FROM music_playlists WHERE id = ?", playlistId);
    if (!source) throw new Error("Playlist no longer exists");
    await transaction.runAsync(
      "INSERT INTO music_playlists (id, name, cover_uri, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      id,
      copyName.trim(),
      source.cover_uri,
      now,
      now,
    );
    await transaction.runAsync(
      `INSERT INTO music_playlist_tracks
        (playlist_id, track_uri, position, title, artist, album, artwork, duration, added_at)
       SELECT ?, track_uri, position, title, artist, album, artwork, duration, ?
       FROM music_playlist_tracks WHERE playlist_id = ?`,
      id,
      now,
      playlistId,
    );
  });
  return id;
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync(
    "DELETE FROM music_playlists WHERE id = ?",
    playlistId,
  );
}

export async function updatePlaylistCover(
  playlistId: string,
  coverUri: string | null,
): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync(
    "UPDATE music_playlists SET cover_uri = ?, updated_at = ? WHERE id = ?",
    coverUri,
    Date.now(),
    playlistId,
  );
}

export async function addTracksToPlaylist(
  playlistId: string,
  tracks: AudioTrack[],
): Promise<void> {
  if (tracks.length === 0) return;
  const database = await getMusicDatabase();
  const now = Date.now();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    const result = await transaction.getFirstAsync<{ position: number | null }>(
      "SELECT MAX(position) AS position FROM music_playlist_tracks WHERE playlist_id = ?",
      playlistId,
    );
    const startPosition = (result?.position ?? -1) + 1;
    for (const [index, track] of tracks.entries()) {
      await transaction.runAsync(
        `INSERT OR IGNORE INTO music_playlist_tracks
          (playlist_id, track_uri, position, title, artist, album, artwork, duration, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        playlistId,
        track.uri,
        startPosition + index,
        track.title?.trim() || track.uri.split("/").pop() || track.uri,
        track.artist ?? null,
        track.album ?? null,
        track.artwork ?? null,
        typeof track.duration === "number" ? track.duration : null,
        now,
      );
    }
    await transaction.runAsync(
      "UPDATE music_playlists SET updated_at = ? WHERE id = ?",
      now,
      playlistId,
    );
  });
}

export async function removeTrackFromPlaylist(
  playlistId: string,
  trackUri: string,
): Promise<void> {
  const database = await getMusicDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      "DELETE FROM music_playlist_tracks WHERE playlist_id = ? AND track_uri = ?",
      playlistId,
      trackUri,
    );
    const tracks = await transaction.getAllAsync<{ track_uri: string }>(
      "SELECT track_uri FROM music_playlist_tracks WHERE playlist_id = ? ORDER BY position",
      playlistId,
    );
    for (const [position, track] of tracks.entries()) {
      await transaction.runAsync(
        "UPDATE music_playlist_tracks SET position = ? WHERE playlist_id = ? AND track_uri = ?",
        position,
        playlistId,
        track.track_uri,
      );
    }
    await transaction.runAsync(
      "UPDATE music_playlists SET updated_at = ? WHERE id = ?",
      Date.now(),
      playlistId,
    );
  });
}

/**
 * Removes every occurrence of a track URI from all regular playlists,
 * reindexing positions in each affected playlist. Used after the underlying
 * audio file has been permanently deleted from the device.
 */
export async function removeTrackFromAllPlaylists(
  trackUri: string,
): Promise<void> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<{ playlist_id: string }>(
    "SELECT DISTINCT playlist_id FROM music_playlist_tracks WHERE track_uri = ?",
    trackUri,
  );
  for (const row of rows) {
    await removeTrackFromPlaylist(row.playlist_id, trackUri);
  }
}

export async function reorderPlaylistTracks(
  playlistId: string,
  tracks: PlaylistTrack[],
): Promise<void> {
  const database = await getMusicDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      "UPDATE music_playlist_tracks SET position = position + 1000000 WHERE playlist_id = ?",
      playlistId,
    );
    for (const [position, track] of tracks.entries()) {
      await transaction.runAsync(
        "UPDATE music_playlist_tracks SET position = ? WHERE playlist_id = ? AND track_uri = ?",
        position,
        playlistId,
        track.uri,
      );
    }
    await transaction.runAsync(
      "UPDATE music_playlists SET updated_at = ? WHERE id = ?",
      Date.now(),
      playlistId,
    );
  });
}

export async function exportPlaylistM3U(
  playlist: Playlist,
  tracks: PlaylistTrack[],
): Promise<string> {
  const lines = ["#EXTM3U", `#PLAYLIST:${playlist.name}`];
  for (const track of tracks) {
    const duration =
      typeof track.duration === "number" ? Math.floor(track.duration) : -1;
    const artist = track.artist?.trim();
    const title =
      track.title?.trim() || track.uri.split("/").pop() || track.uri;
    lines.push(`#EXTINF:${duration},${artist ? `${artist} - ` : ""}${title}`);
    lines.push(track.uri);
  }
  return `${lines.join("\n")}\n`;
}
