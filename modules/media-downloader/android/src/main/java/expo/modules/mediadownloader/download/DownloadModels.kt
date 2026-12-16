package expo.modules.mediadownloader.download

/** Typed download states. Values are the persisted/UI strings shared with React Native. */
object DownloadStatus {
  const val QUEUED = "queued"
  const val PREPARING = "preparing"
  const val DOWNLOADING = "downloading"
  const val PAUSED = "paused"
  const val WAITING_FOR_NETWORK = "waiting_for_network"
  const val INTERRUPTED = "interrupted"
  const val RECOVERING = "recovering"
  const val PROCESSING = "processing"
  const val FINALIZING = "finalizing"
  const val COMPLETED = "completed"
  const val FAILED = "failed"
  const val CANCELLED = "cancelled"

  val ALL = setOf(
    QUEUED, PREPARING, DOWNLOADING, PAUSED, WAITING_FOR_NETWORK, INTERRUPTED,
    RECOVERING, PROCESSING, FINALIZING, COMPLETED, FAILED, CANCELLED,
  )

  val TERMINAL = setOf(COMPLETED, CANCELLED)

  /** Central transition table. Same-state transitions are always allowed (progress checkpoints). */
  private val TRANSITIONS: Map<String, Set<String>> = mapOf(
    QUEUED to setOf(PREPARING, PAUSED, WAITING_FOR_NETWORK, CANCELLED),
    PREPARING to setOf(DOWNLOADING, PAUSED, WAITING_FOR_NETWORK, INTERRUPTED, FAILED, CANCELLED),
    DOWNLOADING to setOf(PROCESSING, FINALIZING, PAUSED, WAITING_FOR_NETWORK, INTERRUPTED, FAILED, CANCELLED),
    PAUSED to setOf(QUEUED, CANCELLED),
    WAITING_FOR_NETWORK to setOf(QUEUED, PAUSED, CANCELLED),
    INTERRUPTED to setOf(RECOVERING, QUEUED, PAUSED, FAILED, CANCELLED),
    RECOVERING to setOf(QUEUED, WAITING_FOR_NETWORK, PAUSED, FAILED, CANCELLED),
    PROCESSING to setOf(FINALIZING, PAUSED, INTERRUPTED, FAILED, CANCELLED),
    FINALIZING to setOf(COMPLETED, INTERRUPTED, FAILED, CANCELLED),
    FAILED to setOf(QUEUED, CANCELLED),
    COMPLETED to emptySet(),
    // Manual retry is the only way out of cancelled; recovery/retry scheduling
    // never transitions here automatically (reconcile leaves cancelled jobs alone).
    CANCELLED to setOf(QUEUED),
  )

  fun canTransition(from: String, to: String): Boolean =
    from == to || TRANSITIONS[from]?.contains(to) == true

  fun isActive(status: String): Boolean =
    status == PREPARING || status == DOWNLOADING || status == PROCESSING ||
      status == FINALIZING || status == RECOVERING
}

data class DownloadJob(
  val id: String,
  val provider: String,
  val formatId: String?,
  val sourceUrl: String,
  val downloadUrl: String,
  val filename: String,
  val mimeType: String,
  val mediaType: String,
  val expectedBytes: Long?,
  val downloadedBytes: Long,
  val status: String,
  val fileUri: String?,
  val partialPath: String?,
  val etag: String?,
  val lastModified: String?,
  val retryCount: Int,
  val nextRetryAt: Long?,
  val resumeSupported: Boolean,
  val errorCode: String?,
  val error: String?,
  val createdAt: Long,
  val updatedAt: Long,
  val completedAt: Long?,
) {
  fun canPause(): Boolean =
    status == DownloadStatus.DOWNLOADING || status == DownloadStatus.QUEUED ||
      status == DownloadStatus.WAITING_FOR_NETWORK

  fun canResume(): Boolean =
    status == DownloadStatus.PAUSED || status == DownloadStatus.WAITING_FOR_NETWORK

  fun canCancel(): Boolean =
    status !in DownloadStatus.TERMINAL && status != DownloadStatus.FAILED

  fun withStatus(
    newStatus: String,
    now: Long = System.currentTimeMillis(),
  ): DownloadJob = copy(
    status = newStatus,
    updatedAt = now,
    completedAt = if (newStatus == DownloadStatus.COMPLETED && completedAt == null) now else completedAt,
  )

  fun toMap(progress: DownloadProgressTracker.Snapshot? = null): Map<String, Any?> = mapOf<String, Any?>(
    "id" to id,
    "provider" to provider,
    "formatId" to formatId,
    "sourceUrl" to sourceUrl,
    "downloadUrl" to downloadUrl,
    "filename" to filename,
    "mimeType" to mimeType,
    "mediaType" to mediaType,
    "expectedBytes" to expectedBytes,
    "downloadedBytes" to downloadedBytes,
    "status" to status,
    "fileUri" to fileUri,
    "partialPath" to partialPath,
    "etag" to etag,
    "lastModified" to lastModified,
    "retryCount" to retryCount,
    "nextRetryAt" to nextRetryAt,
    "resumeSupported" to resumeSupported,
    "errorCode" to errorCode,
    "error" to error,
    "createdAt" to createdAt,
    "updatedAt" to updatedAt,
    "completedAt" to completedAt,
    "progress" to (progress?.progress ?: progressRatio(downloadedBytes, expectedBytes)) as Any?,
    "speedBytesPerSecond" to progress?.speedBytesPerSecond,
    "etaSeconds" to progress?.etaSeconds,
    "canPause" to canPause(),
    "canResume" to canResume(),
    "canCancel" to canCancel(),
  )

  companion object {
    fun progressRatio(downloaded: Long, expected: Long?): Double? {
      if (expected == null || expected <= 0L || downloaded < 0L) return null
      return (downloaded.toDouble() / expected.toDouble()).coerceIn(0.0, 1.0)
    }
  }
}

class DownloadInterruptedSignal(val signal: String) :
  Exception("Download interrupted: $signal")

class DownloadFailure(
  val code: String,
  val retryable: Boolean,
  message: String,
  cause: Throwable? = null,
) : Exception(message, cause)

/** Pure retry classification + bounded exponential backoff, unit-testable without Android. */
object DownloadRetryPolicy {
  const val ERROR_NETWORK = "ERR_DOWNLOAD_NETWORK"
  const val ERROR_TIMEOUT = "ERR_DOWNLOAD_TIMEOUT"
  const val ERROR_RATE_LIMITED = "ERR_DOWNLOAD_RATE_LIMITED"
  const val ERROR_SERVER = "ERR_DOWNLOAD_SERVER"
  const val ERROR_STORAGE = "ERR_DOWNLOAD_STORAGE"
  const val ERROR_INVALID = "ERR_DOWNLOAD_INVALID"
  const val ERROR_UNSUPPORTED_FORMAT = "ERR_DOWNLOAD_UNSUPPORTED_FORMAT"
  const val ERROR_EXPIRED = "ERR_DOWNLOAD_EXPIRED"
  const val ERROR_PERMISSION = "ERR_DOWNLOAD_PERMISSION"
  const val ERROR_CORRUPT = "ERR_DOWNLOAD_CORRUPT"
  const val ERROR_PROCESSING = "ERR_DOWNLOAD_PROCESSING"
  const val ERROR_UNKNOWN = "ERR_DOWNLOAD_UNKNOWN"

  private val RETRYABLE_CODES = setOf(
    ERROR_NETWORK, ERROR_TIMEOUT, ERROR_RATE_LIMITED, ERROR_SERVER, ERROR_EXPIRED,
  )

  fun isRetryable(code: String?): Boolean = code != null && code in RETRYABLE_CODES

  /** Delay before retry number [retryCount] (1-based), bounded exponential backoff. */
  fun backoffMs(retryCount: Int, retryAfterMs: Long? = null): Long {
    if (retryAfterMs != null && retryAfterMs > 0L) return retryAfterMs.coerceAtMost(MAX_BACKOFF_MS)
    val exponent = (retryCount - 1).coerceIn(0, 6)
    return (BASE_BACKOFF_MS * (1L shl exponent)).coerceAtMost(MAX_BACKOFF_MS)
  }

  private const val BASE_BACKOFF_MS = 2_000L
  private const val MAX_BACKOFF_MS = 60_000L
}

/** Computes speed/ETA from monotonic checkpoints; never fabricates values for unknown totals. */
class DownloadProgressTracker {
  data class Snapshot(
    val progress: Double?,
    val speedBytesPerSecond: Long?,
    val etaSeconds: Long?,
  )

  private var lastBytes: Long = -1L
  private var lastAtMs: Long = 0L
  private var speedEma: Double = 0.0

  @Synchronized
  fun onProgress(downloadedBytes: Long, totalBytes: Long?): Snapshot {
    val now = System.currentTimeMillis()
    if (lastBytes >= 0L && now > lastAtMs && downloadedBytes >= lastBytes) {
      val instant = (downloadedBytes - lastBytes).toDouble() * 1000.0 / (now - lastAtMs).toDouble()
      speedEma = if (speedEma == 0.0) instant else speedEma * 0.6 + instant * 0.4
    }
    lastBytes = downloadedBytes
    lastAtMs = now
    val speed = if (speedEma > 0.0) speedEma.toLong() else null
    val eta = if (speed != null && totalBytes != null && totalBytes > downloadedBytes) {
      (totalBytes - downloadedBytes) / speed
    } else {
      null
    }
    return Snapshot(DownloadJob.progressRatio(downloadedBytes, totalBytes), speed, eta)
  }

  @Synchronized
  fun snapshot(downloadedBytes: Long, totalBytes: Long?): Snapshot {
    val speed = if (speedEma > 0.0) speedEma.toLong() else null
    val eta = if (speed != null && totalBytes != null && totalBytes > downloadedBytes) {
      (totalBytes - downloadedBytes) / speed
    } else null
    return Snapshot(DownloadJob.progressRatio(downloadedBytes, totalBytes), speed, eta)
  }
}

/** Native-side download preferences, readable without the JavaScript runtime. */
data class DownloadSettings(
  val wifiOnly: Boolean = false,
  val progressNotifications: Boolean = true,
  val completionNotifications: Boolean = true,
  val failureNotifications: Boolean = true,
  val autoRecover: Boolean = true,
  val backgroundEnabled: Boolean = true,
  val maxRetries: Int = 3,
  val language: String = "en-US",
)
