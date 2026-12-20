import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import { getMusicDatabase } from "@/services/music/musicDatabase";
import {
  cleanMetadataValue,
  type MetadataOverride,
  type MetadataSource,
} from "./musicTaggingTypes.ts";

type OverrideRow = {
  track_uri: string;
  original_title: string | null;
  original_artist: string | null;
  original_album: string | null;
  override_title: string | null;
  override_artist: string | null;
  override_album: string | null;
  metadata_source: string;
  model_id: string | null;
  input_fingerprint: string;
  created_at: number;
  updated_at: number;
};

const mapOverride = (row: OverrideRow): MetadataOverride => ({
  trackUri: row.track_uri,
  originalTitle: row.original_title,
  originalArtist: row.original_artist,
  originalAlbum: row.original_album,
  overrideTitle: row.override_title,
  overrideArtist: row.override_artist,
  overrideAlbum: row.override_album,
  metadataSource: (row.metadata_source as MetadataSource) || "manual",
  modelId: row.model_id,
  inputFingerprint: row.input_fingerprint,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// In-process pub/sub so every mounted library resolves overrides consistently
// after an apply/restore, without each screen polling the database.
const listeners = new Set<() => void>();
export const subscribeMetadataOverrides = (
  listener: () => void,
): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const notifyOverridesChanged = () => {
  for (const listener of listeners) listener();
};

export const listMetadataOverrides =
  async (): Promise<Map<string, MetadataOverride>> => {
    const database = await getMusicDatabase();
    const rows = await database.getAllAsync<OverrideRow>(
      "SELECT * FROM music_metadata_overrides",
    );
    return new Map(rows.map((row) => [row.track_uri, mapOverride(row)]));
  };

export type MetadataFields = {
  title: string | null;
  artist: string | null;
  album: string | null;
};

export const saveMetadataOverride = async (input: {
  track: AudioTrack;
  fields: MetadataFields;
  source: MetadataSource;
  modelId: string | null;
  inputFingerprint: string;
}): Promise<MetadataOverride> => {
  const database = await getMusicDatabase();
  const now = Date.now();
  const existing = await database.getFirstAsync<OverrideRow>(
    "SELECT * FROM music_metadata_overrides WHERE track_uri = ?",
    input.track.uri,
  );
  const override: MetadataOverride = {
    trackUri: input.track.uri,
    // Keep the very first originals so Restore always returns to the
    // pre-AI metadata, even across repeated corrections.
    originalTitle:
      existing
        ? existing.original_title
        : cleanMetadataValue(input.track.title),
    originalArtist:
      existing
        ? existing.original_artist
        : cleanMetadataValue(input.track.artist),
    originalAlbum:
      existing
        ? existing.original_album
        : cleanMetadataValue(input.track.album),
    overrideTitle: cleanMetadataValue(input.fields.title),
    overrideArtist: cleanMetadataValue(input.fields.artist),
    overrideAlbum: cleanMetadataValue(input.fields.album),
    metadataSource: input.source,
    modelId: input.modelId,
    inputFingerprint: input.inputFingerprint,
    createdAt: existing?.created_at ?? now,
    updatedAt: now,
  };
  await database.runAsync(
    `INSERT OR REPLACE INTO music_metadata_overrides
       (track_uri, original_title, original_artist, original_album,
        override_title, override_artist, override_album, metadata_source,
        model_id, input_fingerprint, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    override.trackUri,
    override.originalTitle,
    override.originalArtist,
    override.originalAlbum,
    override.overrideTitle,
    override.overrideArtist,
    override.overrideAlbum,
    override.metadataSource,
    override.modelId,
    override.inputFingerprint,
    override.createdAt,
    override.updatedAt,
  );
  // Playlist rows store display snapshots; keep them in sync while
  // preserving membership, positions and favourites/history (keyed by URI).
  if (input.source === "manual") {
    await database.runAsync(
      `UPDATE music_playlist_tracks
       SET title = ?, artist = ?, album = ?
       WHERE track_uri = ?`,
      override.overrideTitle,
      override.overrideArtist,
      override.overrideAlbum,
      override.trackUri,
    );
  } else {
    await database.runAsync(
      `UPDATE music_playlist_tracks
       SET title = COALESCE(?, title), artist = COALESCE(?, artist),
           album = COALESCE(?, album)
       WHERE track_uri = ?`,
      override.overrideTitle,
      override.overrideArtist,
      override.overrideAlbum,
      override.trackUri,
    );
  }
  notifyOverridesChanged();
  return override;
};

export const deleteMetadataOverride = async (trackUri: string): Promise<void> => {
  const database = await getMusicDatabase();
  const existing = await database.getFirstAsync<OverrideRow>(
    "SELECT * FROM music_metadata_overrides WHERE track_uri = ?",
    trackUri,
  );
  await database.runAsync(
    "DELETE FROM music_metadata_overrides WHERE track_uri = ?",
    trackUri,
  );
  if (existing) {
    await database.runAsync(
      `UPDATE music_playlist_tracks
       SET title = ?, artist = ?, album = ?
       WHERE track_uri = ?`,
      existing.original_title,
      existing.original_artist,
      existing.original_album,
      trackUri,
    );
  }
  notifyOverridesChanged();
};

export const clearAllMetadataOverrides = async (): Promise<void> => {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<OverrideRow>(
    "SELECT * FROM music_metadata_overrides",
  );
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync("DELETE FROM music_metadata_overrides");
    for (const row of rows) {
      await transaction.runAsync(
        `UPDATE music_playlist_tracks
         SET title = ?, artist = ?, album = ?
         WHERE track_uri = ?`,
        row.original_title,
        row.original_artist,
        row.original_album,
        row.track_uri,
      );
    }
  });
  notifyOverridesChanged();
};

/**
 * Central metadata resolution (priority 1: user-approved override).
 * Non-empty fields replace underlying values. Manual null fields explicitly
 * clear the corresponding value; AI/filename null fields leave it unchanged.
 */
export const applyMetadataOverride = <T extends AudioTrack>(
  track: T,
  override: MetadataOverride | undefined,
): T => {
  if (!override) return track;
  const resolved: AudioTrack = { ...track };
  const title = cleanMetadataValue(override.overrideTitle);
  if (title) {
    resolved.title = title;
  } else if (override.metadataSource === "manual" && override.overrideTitle === null) {
    resolved.title = undefined;
  }
  const artist = cleanMetadataValue(override.overrideArtist);
  if (artist) {
    resolved.artist = artist;
  } else if (override.metadataSource === "manual" && override.overrideArtist === null) {
    resolved.artist = undefined;
  }
  const album = cleanMetadataValue(override.overrideAlbum);
  if (album) {
    resolved.album = album;
  } else if (override.metadataSource === "manual" && override.overrideAlbum === null) {
    resolved.album = undefined;
  }
  // Display code uses this marker to show the approved
  // `Artist - Song Title` verbatim instead of filename formatting.
  if (title) resolved.metadataOverridden = true;
  return resolved as T;
};

export const getDisplayMetadata = (
  track: AudioTrack,
  override: MetadataOverride | undefined,
): MetadataFields => {
  if (!override) {
    return {
      title: cleanMetadataValue(track.title),
      artist: cleanMetadataValue(track.artist),
      album: cleanMetadataValue(track.album),
    };
  }
  return {
    title:
      override.metadataSource === "manual" && override.overrideTitle === null
        ? null
        : cleanMetadataValue(override.overrideTitle ?? track.title),
    artist:
      override.metadataSource === "manual" && override.overrideArtist === null
        ? null
        : cleanMetadataValue(override.overrideArtist ?? track.artist),
    album:
      override.metadataSource === "manual" && override.overrideAlbum === null
        ? null
        : cleanMetadataValue(override.overrideAlbum ?? track.album),
  };
};
