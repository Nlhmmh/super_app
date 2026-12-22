import { retryableInitialization } from "@/services/retryableInitialization";
import { openDatabaseAsync } from "expo-sqlite";
import type { DownloadPauseState } from "expo-file-system";

export type DownloadStatus =
  | "queued"
  | "preparing"
  | "downloading"
  | "paused"
  | "waiting_for_network"
  | "interrupted"
  | "recovering"
  | "processing"
  | "finalizing"
  | "completed"
  | "failed"
  | "cancelled";

export type MediaDownload = {
  id: string;
  provider: "direct" | "youtube";
  formatId: string | null;
  sourceUrl: string;
  downloadUrl: string;
  filename: string;
  mimeType: string;
  mediaType: "video" | "audio";
  expectedBytes: number | null;
  downloadedBytes: number;
  status: DownloadStatus;
  fileUri: string | null;
  resumeState: DownloadPauseState | null;
  error: string | null;
  /** Structured native error code (ERR_DOWNLOAD_*), null when none. */
  errorCode: string | null;
  /** HTTP validators persisted by the native manager for safe resume. */
  etag: string | null;
  lastModified: string | null;
  retryCount: number;
  nextRetryAt: number | null;
  resumeSupported: boolean;
  completedAt: number | null;
  /** Capability flags reported by the native manager for the current state. */
  canPause: boolean;
  canResume: boolean;
  canCancel: boolean;
  createdAt: number;
  updatedAt: number;
  lastPosition: number;
  /**
   * True once the user cleared this completed record from download history.
   * The file stays in the Library: history and library are independent views
   * of the same row, so clearing history never hides or deletes media.
   */
  historyHidden: boolean;
};

type DownloadRow = Omit<
  MediaDownload,
  | "resumeState"
  | "resumeSupported"
  | "canPause"
  | "canResume"
  | "canCancel"
  | "historyHidden"
> & {
  resumeState: string | null;
  resumeSupported: number;
  canPause: number;
  canResume: number;
  canCancel: number;
  historyHidden: number;
};

const openDatabase = retryableInitialization(() =>
  openDatabaseAsync("media-tools.db"),
);

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS media_downloads (
    id TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL DEFAULT 'direct',
    format_id TEXT,
    source_url TEXT NOT NULL,
    download_url TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('video', 'audio')),
    expected_bytes INTEGER,
    downloaded_bytes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    file_uri TEXT,
    resume_state TEXT,
    error TEXT,
    error_code TEXT,
    etag TEXT,
    last_modified TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    next_retry_at INTEGER,
    resume_supported INTEGER NOT NULL DEFAULT 0,
    completed_at INTEGER,
    can_pause INTEGER NOT NULL DEFAULT 0,
    can_resume INTEGER NOT NULL DEFAULT 0,
    can_cancel INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    last_position REAL NOT NULL DEFAULT 0,
    history_hidden INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS media_downloads_status
    ON media_downloads(status, created_at);
  CREATE INDEX IF NOT EXISTS media_downloads_source
    ON media_downloads(source_url, status);
`;

export const getMediaDatabase = retryableInitialization(async () => {
  const database = await openDatabase();
  await database.execAsync(SCHEMA);
  const columns = await database.getAllAsync<{ name: string }>(
    "PRAGMA table_info(media_downloads)",
  );
  if (!columns.some((column) => column.name === "provider")) {
    await database.execAsync(
      "ALTER TABLE media_downloads ADD COLUMN provider TEXT NOT NULL DEFAULT 'direct'",
    );
  }
  if (!columns.some((column) => column.name === "format_id")) {
    await database.execAsync(
      "ALTER TABLE media_downloads ADD COLUMN format_id TEXT",
    );
  }
  // Native-manager execution/recovery columns. Added in place; existing
  // records, files and playback positions are preserved.
  const addedColumns: Record<string, string> = {
    error_code: "TEXT",
    etag: "TEXT",
    last_modified: "TEXT",
    retry_count: "INTEGER NOT NULL DEFAULT 0",
    next_retry_at: "INTEGER",
    resume_supported: "INTEGER NOT NULL DEFAULT 0",
    completed_at: "INTEGER",
    can_pause: "INTEGER NOT NULL DEFAULT 0",
    can_resume: "INTEGER NOT NULL DEFAULT 0",
    can_cancel: "INTEGER NOT NULL DEFAULT 0",
    // Independent history visibility (Downloads screen). Defaults to visible
    // so every existing record keeps its current history and library state.
    history_hidden: "INTEGER NOT NULL DEFAULT 0",
  };
  for (const [name, definition] of Object.entries(addedColumns)) {
    if (!columns.some((column) => column.name === name)) {
      await database.execAsync(
        `ALTER TABLE media_downloads ADD COLUMN ${name} ${definition}`,
      );
    }
  }
  return database;
});

function mapRow(row: DownloadRow): MediaDownload {
  return {
    ...row,
    resumeState: row.resumeState
      ? (JSON.parse(row.resumeState) as DownloadPauseState)
      : null,
    resumeSupported: row.resumeSupported === 1,
    canPause: row.canPause === 1,
    canResume: row.canResume === 1,
    canCancel: row.canCancel === 1,
    historyHidden: row.historyHidden === 1,
  };
}

export async function listMediaDownloads(): Promise<MediaDownload[]> {
  const database = await getMediaDatabase();
  const rows = await database.getAllAsync<DownloadRow>(
    `SELECT id, provider, format_id AS formatId,
      source_url AS sourceUrl, download_url AS downloadUrl,
      filename, mime_type AS mimeType, media_type AS mediaType,
      expected_bytes AS expectedBytes, downloaded_bytes AS downloadedBytes,
      status, file_uri AS fileUri, resume_state AS resumeState, error,
      error_code AS errorCode, etag, last_modified AS lastModified,
      retry_count AS retryCount, next_retry_at AS nextRetryAt,
      resume_supported AS resumeSupported, completed_at AS completedAt,
      can_pause AS canPause, can_resume AS canResume, can_cancel AS canCancel,
      created_at AS createdAt, updated_at AS updatedAt,
      last_position AS lastPosition, history_hidden AS historyHidden
      FROM media_downloads ORDER BY created_at DESC`,
  );
  return rows.map(mapRow);
}

export async function saveMediaDownload(item: MediaDownload): Promise<void> {
  const database = await getMediaDatabase();
  await database.runAsync(
    `INSERT INTO media_downloads (
      id, provider, format_id, source_url, download_url, filename, mime_type, media_type,
      expected_bytes, downloaded_bytes, status, file_uri, resume_state, error,
      error_code, etag, last_modified, retry_count, next_retry_at, resume_supported,
      completed_at, can_pause, can_resume, can_cancel,
      created_at, updated_at, last_position, history_hidden
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      provider = excluded.provider,
      format_id = excluded.format_id,
      source_url = excluded.source_url,
      download_url = excluded.download_url,
      filename = excluded.filename,
      mime_type = excluded.mime_type,
      media_type = excluded.media_type,
      expected_bytes = excluded.expected_bytes,
      downloaded_bytes = excluded.downloaded_bytes,
      status = excluded.status,
      file_uri = excluded.file_uri,
      resume_state = excluded.resume_state,
      error = excluded.error,
      error_code = excluded.error_code,
      etag = excluded.etag,
      last_modified = excluded.last_modified,
      retry_count = excluded.retry_count,
      next_retry_at = excluded.next_retry_at,
      resume_supported = excluded.resume_supported,
      completed_at = excluded.completed_at,
      can_pause = excluded.can_pause,
      can_resume = excluded.can_resume,
      can_cancel = excluded.can_cancel,
      updated_at = excluded.updated_at,
      last_position = excluded.last_position,
      history_hidden = excluded.history_hidden`,
    item.id,
    item.provider,
    item.formatId,
    item.sourceUrl,
    item.downloadUrl,
    item.filename,
    item.mimeType,
    item.mediaType,
    item.expectedBytes,
    item.downloadedBytes,
    item.status,
    item.fileUri,
    item.resumeState ? JSON.stringify(item.resumeState) : null,
    item.error,
    item.errorCode,
    item.etag,
    item.lastModified,
    item.retryCount,
    item.nextRetryAt,
    item.resumeSupported ? 1 : 0,
    item.completedAt,
    item.canPause ? 1 : 0,
    item.canResume ? 1 : 0,
    item.canCancel ? 1 : 0,
    item.createdAt,
    item.updatedAt,
    item.lastPosition,
    item.historyHidden ? 1 : 0,
  );
}

export async function removeMediaDownload(id: string): Promise<void> {
  const database = await getMediaDatabase();
  await database.runAsync("DELETE FROM media_downloads WHERE id = ?", id);
}

/**
 * Removes Media Tools rows whose published file is the given URI, or — when
 * a numeric MediaStore asset ID is known — any row pointing at the same
 * MediaStore item through a different collection URI. Used to keep Media
 * Tools records in sync after a library track's file was deleted.
 */
export async function removeMediaDownloadsByFileUri(
  fileUri: string,
  assetId?: string,
): Promise<void> {
  const database = await getMediaDatabase();
  if (assetId && /^\d+$/.test(assetId)) {
    await database.runAsync(
      "DELETE FROM media_downloads WHERE file_uri = ? OR file_uri LIKE ?",
      fileUri,
      `%/${assetId}`,
    );
    return;
  }
  await database.runAsync(
    "DELETE FROM media_downloads WHERE file_uri = ?",
    fileUri,
  );
}

/**
 * Clears download history without touching downloaded media: failed and
 * cancelled records, and completed records without a published file, are
 * deleted (none owns media); completed records with a file are only
 * hidden from history so the Library keeps them.
 * Outstanding jobs are never affected.
 */
export async function clearMediaDownloadHistory(): Promise<void> {
  const database = await getMediaDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync(
      `DELETE FROM media_downloads WHERE status IN ('failed', 'cancelled')
        OR (status = 'completed' AND file_uri IS NULL)`,
    );
    await database.runAsync(
      "UPDATE media_downloads SET history_hidden = 1 WHERE status = 'completed'",
    );
  });
}
