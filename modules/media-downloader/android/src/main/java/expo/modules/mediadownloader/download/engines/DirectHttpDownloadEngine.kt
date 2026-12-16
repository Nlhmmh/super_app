package expo.modules.mediadownloader.download.engines

import expo.modules.mediadownloader.download.DownloadFailure
import expo.modules.mediadownloader.download.DownloadInterruptedSignal
import expo.modules.mediadownloader.download.DownloadRetryPolicy
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/**
 * Durable direct-HTTPS engine using HttpURLConnection.
 * Partial data lives in app-private files storage and resume is validated with
 * Range/If-Range, Content-Range, ETag and Last-Modified before appending.
 */
class DirectHttpDownloadEngine {

  interface ProgressCallback {
    fun onProgress(downloadedBytes: Long, totalBytes: Long?, resumeSupported: Boolean)
  }

  /** Set by the manager so pause/cancel can unblock a stuck read. */
  @Volatile var activeConnection: HttpURLConnection? = null

  fun download(
    url: String,
    partialFile: File,
    savedEtag: String?,
    savedLastModified: String?,
    controlState: () -> String,
    callback: ProgressCallback,
  ): Result {
    validateHttpsUrl(url)
    partialFile.parentFile?.mkdirs()
    var offset = if (partialFile.isFile) partialFile.length() else 0L
    var restartAttempted = false

    while (true) {
      val connection = openConnection(url, offset, savedEtag, savedLastModified)
      activeConnection = connection
      try {
        val code = connection.responseCode
        when (code) {
          HttpURLConnection.HTTP_PARTIAL -> {
            val range = parseContentRange(connection.getHeaderField("Content-Range"))
            if (range == null || range.first != offset) {
              if (offset > 0L && !restartAttempted) {
                // Never append data whose range does not continue our partial file.
                truncate(partialFile)
                offset = 0L
                restartAttempted = true
                continue
              }
              throw DownloadFailure(
                DownloadRetryPolicy.ERROR_CORRUPT, false,
                "The server returned an invalid partial-content range.",
              )
            }
            val total = range.third
            callback.onProgress(offset, total, true)
            streamToFile(connection, partialFile, offset, total, append = true, controlState, callback)
            return Result(partialFile, total, connection.etag(), connection.lastModifiedHeader(), true)
          }
          HttpURLConnection.HTTP_OK -> {
            // Server ignored Range (or no resume was requested): never append a full
            // response to an existing partial file.
            if (offset > 0L) {
              truncate(partialFile)
              offset = 0L
            }
            val total = connection.contentLengthLong.takeIf { it > 0L }
            checkMime(connection.contentType)
            streamToFile(connection, partialFile, 0L, total, append = false, controlState, callback)
            return Result(partialFile, total, connection.etag(), connection.lastModifiedHeader(), total != null)
          }
          416 -> {
            if (partialFile.isFile && partialFile.length() > 0L && !restartAttempted) {
              // Possibly already complete; let the manager validate size/authenticity.
              return Result(partialFile, null, savedEtag, savedLastModified, true)
            }
            if (!restartAttempted) {
              truncate(partialFile)
              offset = 0L
              restartAttempted = true
              continue
            }
            throw DownloadFailure(
              DownloadRetryPolicy.ERROR_CORRUPT, false,
              "The server cannot resume this download.",
            )
          }
          408, 429 -> {
            val retryAfterMs = parseRetryAfterMs(connection.getHeaderField("Retry-After"))
            throw DownloadFailure(
              if (code == 429) DownloadRetryPolicy.ERROR_RATE_LIMITED else DownloadRetryPolicy.ERROR_TIMEOUT,
              true,
              "The media server is temporarily unavailable.",
            ).also { lastRetryAfterMs = retryAfterMs }
          }
          in 500..599 -> throw DownloadFailure(
            DownloadRetryPolicy.ERROR_SERVER, true,
            "The media server reported a temporary error.",
          )
          in 400..499 -> throw DownloadFailure(
            DownloadRetryPolicy.ERROR_INVALID, false,
            "The media server rejected this download.",
          )
          else -> throw DownloadFailure(
            DownloadRetryPolicy.ERROR_NETWORK, true,
            "The media server returned an unexpected response.",
          )
        }
      } catch (error: DownloadFailure) {
        throw error
      } catch (error: DownloadInterruptedSignal) {
        throw error
      } catch (error: IOException) {
        val signal = controlState()
        if (signal.isNotBlank()) throw DownloadInterruptedSignal(signal)
        throw DownloadFailure(
          DownloadRetryPolicy.ERROR_NETWORK, true,
          "The download was interrupted by a network error.", error,
        )
      } finally {
        activeConnection = null
        connection.disconnect()
      }
    }
  }

  data class Result(
    val file: File,
    val totalBytes: Long?,
    val etag: String?,
    val lastModified: String?,
    val resumeSupported: Boolean,
  )

  @Volatile private var lastRetryAfterMs: Long? = null
  fun consumeRetryAfterMs(): Long? = lastRetryAfterMs.also { lastRetryAfterMs = null }

  private fun streamToFile(
    connection: HttpURLConnection,
    file: File,
    startOffset: Long,
    totalBytes: Long?,
    append: Boolean,
    controlState: () -> String,
    callback: ProgressCallback,
  ) {
    val input = connection.inputStream
    val output = FileOutputStream(file, append)
    var downloaded = startOffset
    val buffer = ByteArray(64 * 1024)
    output.use { out ->
      input.use { stream ->
        while (true) {
          val signal = controlState()
          if (signal.isNotBlank()) {
            out.flush()
            throw DownloadInterruptedSignal(signal)
          }
          val read = stream.read(buffer)
          if (read < 0) break
          if (read == 0) continue
          out.write(buffer, 0, read)
          downloaded += read
          callback.onProgress(downloaded, totalBytes, startOffset > 0L)
        }
        out.flush()
      }
    }
  }

  private fun openConnection(
    url: String,
    offset: Long,
    etag: String?,
    lastModified: String?,
  ): HttpURLConnection {
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.requestMethod = "GET"
    connection.instanceFollowRedirects = true
    connection.connectTimeout = 20_000
    connection.readTimeout = 30_000
    connection.useCaches = false
    connection.setRequestProperty("Accept", "audio/*,video/*")
    if (offset > 0L) {
      connection.setRequestProperty("Range", "bytes=$offset-")
      val validator = etag ?: lastModified
      if (!validator.isNullOrBlank()) {
        connection.setRequestProperty("If-Range", validator)
      }
    }
    connection.connect()
    val finalUrl = connection.url
    require(finalUrl.protocol.equals("https", ignoreCase = true)) {
      "Redirected to a non-HTTPS destination."
    }
    return connection
  }

  private fun validateHttpsUrl(raw: String) {
    val uri = try {
      URI(raw.trim())
    } catch (error: Exception) {
      throw DownloadFailure(DownloadRetryPolicy.ERROR_INVALID, false, "Enter a valid HTTPS media URL.", error)
    }
    if (!uri.scheme.equals("https", ignoreCase = true) || uri.userInfo != null || uri.host.isNullOrBlank()) {
      throw DownloadFailure(DownloadRetryPolicy.ERROR_INVALID, false, "Enter a valid HTTPS media URL.")
    }
  }

  private fun checkMime(contentType: String?) {
    if (contentType.isNullOrBlank()) return
    val mime = contentType.substringBefore(";").trim().lowercase()
    if (!mime.startsWith("audio/") && !mime.startsWith("video/")) {
      throw DownloadFailure(
        DownloadRetryPolicy.ERROR_INVALID, false,
        "This link does not point to a supported audio or video file.",
      )
    }
  }

  private fun truncate(file: File) {
    if (file.isFile) file.delete()
  }

  private fun parseContentRange(value: String?): Triple<Long, Long, Long?>? {
    // Format: bytes <start>-<end>/<total|*>
    if (value.isNullOrBlank()) return null
    val match = CONTENT_RANGE_REGEX.matchEntire(value.trim()) ?: return null
    val start = match.groupValues[1].toLongOrNull() ?: return null
    val end = match.groupValues[2].toLongOrNull() ?: return null
    val total = match.groupValues[3].toLongOrNull()
    if (end < start) return null
    return Triple(start, end, total)
  }

  private fun parseRetryAfterMs(value: String?): Long? {
    val seconds = value?.trim()?.toLongOrNull() ?: return null
    return if (seconds > 0L) seconds * 1000L else null
  }

  private fun HttpURLConnection.etag(): String? = getHeaderField("ETag")
  private fun HttpURLConnection.lastModifiedHeader(): String? = getHeaderField("Last-Modified")

  private companion object {
    val CONTENT_RANGE_REGEX = Regex("""bytes\s+(\d+)-(\d+)/(\d+|\*)""", RegexOption.IGNORE_CASE)
  }
}
