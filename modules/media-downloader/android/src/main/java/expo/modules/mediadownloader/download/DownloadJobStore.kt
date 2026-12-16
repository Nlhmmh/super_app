package expo.modules.mediadownloader.download

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Native persistent job store (authoritative execution state).
 * The React Native `media-tools.db` is a synchronized presentation/library record;
 * this store is the single source of truth for execution and recovery and can be
 * read/written without JavaScript initialization.
 */
class DownloadJobStore(context: Context) :
  SQLiteOpenHelper(context.applicationContext, DATABASE_NAME, null, DATABASE_VERSION) {

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(CREATE_TABLE)
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    // Version 1 is the first native schema; future migrations must migrate in place
    // and must never drop existing jobs or media records.
    if (oldVersion < 1) {
      db.execSQL(CREATE_TABLE)
    }
  }

  @Synchronized
  fun upsert(job: DownloadJob) {
    writableDatabase.insertWithOnConflict(TABLE, null, job.toValues(), SQLiteDatabase.CONFLICT_REPLACE)
  }

  @Synchronized
  fun get(id: String): DownloadJob? {
    readableDatabase.query(TABLE, null, "id = ?", arrayOf(id), null, null, null).use { cursor ->
      return if (cursor.moveToFirst()) cursor.toJob() else null
    }
  }

  @Synchronized
  fun list(): List<DownloadJob> {
    val jobs = mutableListOf<DownloadJob>()
    readableDatabase.query(TABLE, null, null, null, null, null, "created_at ASC").use { cursor ->
      while (cursor.moveToNext()) jobs.add(cursor.toJob())
    }
    return jobs
  }

  /** Oldest queued job whose retry checkpoint has passed, in creation order. */
  @Synchronized
  fun nextQueued(nowMs: Long): DownloadJob? {
    readableDatabase.query(
      TABLE,
      null,
      "status = ? AND (next_retry_at IS NULL OR next_retry_at <= ?)",
      arrayOf(DownloadStatus.QUEUED, nowMs.toString()),
      null,
      null,
      "created_at ASC",
      "1",
    ).use { cursor ->
      return if (cursor.moveToFirst()) cursor.toJob() else null
    }
  }

  @Synchronized
  fun delete(id: String) {
    writableDatabase.delete(TABLE, "id = ?", arrayOf(id))
  }

  @Synchronized
  fun deleteByStatuses(statuses: Collection<String>) {
    if (statuses.isEmpty()) return
    val placeholders = statuses.joinToString(",") { "?" }
    writableDatabase.delete(TABLE, "status IN ($placeholders)", statuses.toTypedArray())
  }

  private fun DownloadJob.toValues(): ContentValues = ContentValues().apply {
    put("id", id)
    put("provider", provider)
    put("format_id", formatId)
    put("source_url", sourceUrl)
    put("download_url", downloadUrl)
    put("filename", filename)
    put("mime_type", mimeType)
    put("media_type", mediaType)
    if (expectedBytes == null) putNull("expected_bytes") else put("expected_bytes", expectedBytes)
    put("downloaded_bytes", downloadedBytes)
    put("status", status)
    put("file_uri", fileUri)
    put("partial_path", partialPath)
    put("etag", etag)
    put("last_modified", lastModified)
    put("retry_count", retryCount)
    if (nextRetryAt == null) putNull("next_retry_at") else put("next_retry_at", nextRetryAt)
    put("resume_supported", if (resumeSupported) 1 else 0)
    put("error_code", errorCode)
    put("error", error)
    put("created_at", createdAt)
    put("updated_at", updatedAt)
    if (completedAt == null) putNull("completed_at") else put("completed_at", completedAt)
  }

  private fun android.database.Cursor.toJob(): DownloadJob = DownloadJob(
    id = getString(col("id")),
    provider = getString(col("provider")),
    formatId = getStringOrNull("format_id"),
    sourceUrl = getString(col("source_url")),
    downloadUrl = getString(col("download_url")),
    filename = getString(col("filename")),
    mimeType = getString(col("mime_type")),
    mediaType = getString(col("media_type")),
    expectedBytes = getLongOrNull("expected_bytes"),
    downloadedBytes = getLong(col("downloaded_bytes")),
    status = getString(col("status")),
    fileUri = getStringOrNull("file_uri"),
    partialPath = getStringOrNull("partial_path"),
    etag = getStringOrNull("etag"),
    lastModified = getStringOrNull("last_modified"),
    retryCount = getInt(col("retry_count")),
    nextRetryAt = getLongOrNull("next_retry_at"),
    resumeSupported = getInt(col("resume_supported")) == 1,
    errorCode = getStringOrNull("error_code"),
    error = getStringOrNull("error"),
    createdAt = getLong(col("created_at")),
    updatedAt = getLong(col("updated_at")),
    completedAt = getLongOrNull("completed_at"),
  )

  private fun android.database.Cursor.col(name: String): Int = getColumnIndexOrThrow(name)
  private fun android.database.Cursor.getStringOrNull(name: String): String? =
    if (isNull(col(name))) null else getString(col(name))
  private fun android.database.Cursor.getLongOrNull(name: String): Long? =
    if (isNull(col(name))) null else getLong(col(name))

  companion object {
    private const val DATABASE_NAME = "media-download-queue.db"
    private const val DATABASE_VERSION = 1
    private const val TABLE = "native_download_jobs"

    private const val CREATE_TABLE = """
      CREATE TABLE IF NOT EXISTS $TABLE (
        id TEXT PRIMARY KEY NOT NULL,
        provider TEXT NOT NULL,
        format_id TEXT,
        source_url TEXT NOT NULL,
        download_url TEXT NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        media_type TEXT NOT NULL,
        expected_bytes INTEGER,
        downloaded_bytes INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        file_uri TEXT,
        partial_path TEXT,
        etag TEXT,
        last_modified TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        next_retry_at INTEGER,
        resume_supported INTEGER NOT NULL DEFAULT 0,
        error_code TEXT,
        error TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        completed_at INTEGER
      )
    """
  }
}

/** SharedPreferences-backed native settings; readable while JavaScript is inactive. */
object DownloadSettingsStore {
  private const val PREFS = "media_download_settings"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @Synchronized
  fun load(context: Context): DownloadSettings {
    val p = prefs(context)
    return DownloadSettings(
      wifiOnly = p.getBoolean("wifi_only", false),
      progressNotifications = p.getBoolean("progress_notifications", true),
      completionNotifications = p.getBoolean("completion_notifications", true),
      failureNotifications = p.getBoolean("failure_notifications", true),
      autoRecover = p.getBoolean("auto_recover", true),
      backgroundEnabled = p.getBoolean("background_enabled", true),
      maxRetries = p.getInt("max_retries", 3).coerceIn(0, 10),
      language = p.getString("language", "en-US") ?: "en-US",
    )
  }

  @Synchronized
  fun save(context: Context, settings: DownloadSettings) {
    prefs(context).edit()
      .putBoolean("wifi_only", settings.wifiOnly)
      .putBoolean("progress_notifications", settings.progressNotifications)
      .putBoolean("completion_notifications", settings.completionNotifications)
      .putBoolean("failure_notifications", settings.failureNotifications)
      .putBoolean("auto_recover", settings.autoRecover)
      .putBoolean("background_enabled", settings.backgroundEnabled)
      .putInt("max_retries", settings.maxRetries.coerceIn(0, 10))
      .putString("language", settings.language)
      .apply()
  }
}
