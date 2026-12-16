package expo.modules.mediadownloader.download.engines

import android.content.Context
import android.net.Uri
import expo.modules.mediadownloader.MediaDownloadProgressListener
import expo.modules.mediadownloader.MediaDownloaderEngine
import expo.modules.mediadownloader.download.DownloadFailure
import expo.modules.mediadownloader.download.DownloadInterruptedSignal
import expo.modules.mediadownloader.download.DownloadRetryPolicy
import expo.modules.kotlin.exception.CodedException
import java.io.File

/**
 * yt-dlp engine adapter. Reuses the existing Chaquopy/Python extraction and
 * download implementation, but runs under the native manager with a stable
 * per-job directory so `.part` files and fragment checkpoints survive pause and
 * process death. Interruption is cooperative: the Python progress hook polls
 * [controlState]; FFmpeg processing is reported via [onProcessing] and cannot be
 * interrupted mid-merge (the manager reports canPause=false while processing).
 */
class YtDlpDownloadEngine(context: Context) {
  private val engine = MediaDownloaderEngine(context.applicationContext)

  fun download(
    url: String,
    formatId: String?,
    jobDirectory: File,
    controlState: () -> String,
    onProgress: (downloadedBytes: Long, expectedBytes: Long?) -> Unit,
    onProcessing: () -> Unit,
  ): Result {
    val response = try {
      engine.downloadWithControl(
        url,
        formatId,
        jobDirectory,
        MediaDownloadProgressListener { downloaded, expected ->
          onProgress(downloaded, expected)
        },
        controlProvider = controlState,
        processingListener = onProcessing,
      )
    } catch (error: CodedException) {
      val code = error.code
      throw DownloadFailure(
        mapCode(code),
        DownloadRetryPolicy.isRetryable(mapCode(code)),
        error.message ?: "The media download failed.",
        error,
      )
    }
    val interrupted = response["interrupted"] as? String
    if (!interrupted.isNullOrBlank()) {
      throw DownloadInterruptedSignal(interrupted)
    }
    val fileUri = response["fileUri"] as? String
      ?: throw DownloadFailure(
        DownloadRetryPolicy.ERROR_CORRUPT, false,
        "The downloaded media file could not be verified.",
      )
    val file = File(Uri.parse(fileUri).path ?: "")
    val filename = response["filename"] as? String ?: file.name
    val sizeBytes = (response["sizeBytes"] as? Number)?.toLong() ?: file.length()
    val mimeType = mimeTypeFor(filename)
    return Result(file, filename, sizeBytes, mimeType)
  }

  data class Result(
    val file: File,
    val filename: String,
    val sizeBytes: Long,
    val mimeType: String,
  )

  private fun mapCode(code: String): String = when (code) {
    "ERR_MEDIA_NETWORK" -> DownloadRetryPolicy.ERROR_NETWORK
    "ERR_MEDIA_HTTP_429" -> DownloadRetryPolicy.ERROR_RATE_LIMITED
    "ERR_MEDIA_HTTP_403" -> DownloadRetryPolicy.ERROR_EXPIRED
    "ERR_MEDIA_UNSUPPORTED_FORMAT", "ERR_MEDIA_PLAYLIST_DISABLED" ->
      DownloadRetryPolicy.ERROR_UNSUPPORTED_FORMAT
    "ERR_MEDIA_STORAGE" -> DownloadRetryPolicy.ERROR_STORAGE
    "ERR_MEDIA_FFMPEG" -> DownloadRetryPolicy.ERROR_PROCESSING
    "ERR_MEDIA_VIDEO_UNAVAILABLE", "ERR_MEDIA_ACCESS_RESTRICTED", "ERR_MEDIA_INVALID_URL" ->
      DownloadRetryPolicy.ERROR_INVALID
    else -> DownloadRetryPolicy.ERROR_UNKNOWN
  }

  private fun mimeTypeFor(filename: String): String {
    val ext = filename.substringAfterLast(".", "").lowercase()
    return when (ext) {
      "mp3" -> "audio/mpeg"
      "m4a" -> "audio/mp4"
      "aac" -> "audio/aac"
      "opus" -> "audio/opus"
      "wav" -> "audio/wav"
      "flac" -> "audio/flac"
      "webm" -> if (ext == "webm") "video/webm" else ext
      "mp4" -> "video/mp4"
      "mkv" -> "video/x-matroska"
      "mov" -> "video/quicktime"
      "avi" -> "video/x-msvideo"
      else -> "video/x-matroska"
    }
  }
}
