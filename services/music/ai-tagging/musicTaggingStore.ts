import { getMusicDatabase } from "@/services/music/musicDatabase";
import {
  type TaggingRecord,
  type TaggingRecordStatus,
  type TaggingSuggestion,
} from "./musicTaggingTypes.ts";

type TaggingRow = {
  id: string;
  track_uri: string;
  model_id: string | null;
  status: string;
  input_fingerprint: string;
  suggested_title: string | null;
  suggested_artist: string | null;
  suggested_album: string | null;
  confidence_json: string | null;
  error_code: string | null;
  created_at: number;
  updated_at: number;
};

const STATUS_SET = new Set<TaggingRecordStatus>([
  "pending",
  "processing",
  "suggested",
  "failed",
  "applied",
  "rejected",
  "cancelled",
]);

const mapRecord = (row: TaggingRow): TaggingRecord => {
  let confidence: TaggingRecord["suggestion"] = null;
  if (row.confidence_json) {
    try {
      const parsed = JSON.parse(row.confidence_json) as {
        title: TaggingSuggestion["confidence"]["title"];
        artist: TaggingSuggestion["confidence"]["artist"];
        album: TaggingSuggestion["confidence"]["album"];
      };
      confidence = {
        title: row.suggested_title,
        artist: row.suggested_artist,
        album: row.suggested_album,
        confidence: {
          title: parsed.title ?? "unknown",
          artist: parsed.artist ?? "unknown",
          album: parsed.album ?? "unknown",
        },
      };
    } catch {
      confidence = null;
    }
  }
  return {
    id: row.id,
    trackUri: row.track_uri,
    modelId: row.model_id,
    status: (STATUS_SET.has(row.status as TaggingRecordStatus)
      ? row.status
      : "failed") as TaggingRecordStatus,
    inputFingerprint: row.input_fingerprint,
    suggestion: confidence,
    errorCode: row.error_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const createId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const createTaggingRecord = async (input: {
  trackUri: string;
  modelId: string | null;
  inputFingerprint: string;
}): Promise<TaggingRecord> => {
  const database = await getMusicDatabase();
  const now = Date.now();
  const record: TaggingRecord = {
    id: createId(),
    trackUri: input.trackUri,
    modelId: input.modelId,
    status: "pending",
    inputFingerprint: input.inputFingerprint,
    suggestion: null,
    errorCode: null,
    createdAt: now,
    updatedAt: now,
  };
  await database.runAsync(
    `INSERT INTO music_tagging_records
       (id, track_uri, model_id, status, input_fingerprint, suggested_title,
        suggested_artist, suggested_album, confidence_json, error_code,
        created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?)`,
    record.id,
    record.trackUri,
    record.modelId,
    record.status,
    record.inputFingerprint,
    now,
    now,
  );
  return record;
};

export const updateTaggingRecord = async (
  id: string,
  patch: {
    status: TaggingRecordStatus;
    suggestion?: TaggingSuggestion | null;
    errorCode?: string | null;
  },
): Promise<void> => {
  const database = await getMusicDatabase();
  const now = Date.now();
  if (patch.suggestion) {
    await database.runAsync(
      `UPDATE music_tagging_records
       SET status = ?, suggested_title = ?, suggested_artist = ?,
           suggested_album = ?, confidence_json = ?, error_code = ?,
           updated_at = ?
       WHERE id = ?`,
      patch.status,
      patch.suggestion.title,
      patch.suggestion.artist,
      patch.suggestion.album,
      JSON.stringify(patch.suggestion.confidence),
      patch.errorCode ?? null,
      now,
      id,
    );
  } else {
    await database.runAsync(
      `UPDATE music_tagging_records
       SET status = ?, error_code = ?, updated_at = ?
       WHERE id = ?`,
      patch.status,
      patch.errorCode ?? null,
      now,
      id,
    );
  }
};

export const listTaggingRecords = async (
  limit = 200,
): Promise<TaggingRecord[]> => {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<TaggingRow>(
    "SELECT * FROM music_tagging_records ORDER BY updated_at DESC LIMIT ?",
    Math.max(1, Math.min(limit, 1000)),
  );
  return rows.map(mapRecord);
};

export const getLatestTaggingRecord = async (
  trackUri: string,
): Promise<TaggingRecord | null> => {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<TaggingRow>(
    "SELECT * FROM music_tagging_records WHERE track_uri = ? ORDER BY updated_at DESC LIMIT 1",
    trackUri,
  );
  return row ? mapRecord(row) : null;
};

/** Most recent reusable suggestion for an unchanged fingerprint + model. */
export const findReusableSuggestion = async (input: {
  trackUri: string;
  inputFingerprint: string;
  modelId: string | null;
}): Promise<TaggingRecord | null> => {
  const database = await getMusicDatabase();
  const row = await database.getFirstAsync<TaggingRow>(
    `SELECT * FROM music_tagging_records
     WHERE track_uri = ? AND input_fingerprint = ? AND model_id IS ?
       AND status IN ('suggested', 'applied') AND suggested_title IS NOT NULL
     ORDER BY updated_at DESC LIMIT 1`,
    input.trackUri,
    input.inputFingerprint,
    input.modelId,
  );
  return row ? mapRecord(row) : null;
};

export const listRecordsByStatus = async (
  status: TaggingRecordStatus,
  limit = 200,
): Promise<TaggingRecord[]> => {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<TaggingRow>(
    "SELECT * FROM music_tagging_records WHERE status = ? ORDER BY updated_at DESC LIMIT ?",
    status,
    Math.max(1, Math.min(limit, 1000)),
  );
  return rows.map(mapRecord);
};

/**
 * Records left in pending/processing by a previous app session are marked
 * failed (interrupted); inference is never auto-resumed after a restart.
 */
export const recoverInterruptedTaggingRecords = async (): Promise<void> => {
  const database = await getMusicDatabase();
  await database.runAsync(
    `UPDATE music_tagging_records
     SET status = 'failed', error_code = 'interrupted', updated_at = ?
     WHERE status IN ('pending', 'processing')`,
    Date.now(),
  );
};

/**
 * Deletes every Smart Tagger record (pending, suggested, applied, …)
 * belonging to one track URI, e.g. after its file was deleted from the
 * device so stale suggestions can never resurface for it.
 */
export const deleteTaggingRecordsForTrack = async (
  trackUri: string,
): Promise<void> => {
  const database = await getMusicDatabase();
  await database.runAsync(
    "DELETE FROM music_tagging_records WHERE track_uri = ?",
    trackUri,
  );
};

export const clearPendingTaggingRecords = async (): Promise<void> => {
  const database = await getMusicDatabase();
  await database.runAsync(
    "DELETE FROM music_tagging_records WHERE status IN ('pending', 'processing', 'suggested', 'cancelled')",
  );
};

export const clearTaggingHistory = async (): Promise<void> => {
  const database = await getMusicDatabase();
  await database.runAsync("DELETE FROM music_tagging_records");
};
