package expo.modules.mediadownloader

import android.content.Context
import android.net.Uri
import android.os.Build
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import expo.modules.kotlin.exception.CodedException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.util.UUID

fun interface MediaDownloadProgressListener {
  fun onProgress(downloadedBytes: Long, expectedBytes: Long?)
}

// Chaquopy calls these methods by name from Python.
internal class MediaDownloadProgressBridge(
  private val listener: MediaDownloadProgressListener?,
  private val controlProvider: (() -> String)? = null,
  private val processingListener: (() -> Unit)? = null,
) {
  fun onProgress(downloadedBytes: Long, expectedBytes: Long?) {
    listener?.onProgress(downloadedBytes, expectedBytes)
  }

  fun controlState(): String = controlProvider?.invoke().orEmpty()

  fun onProcessing() {
    processingListener?.invoke()
  }
}

internal class MediaDownloaderEngine(private val context: Context) {
  private val pythonModule by lazy {
    synchronized(Python::class.java) {
      if (!Python.isStarted()) {
        Python.start(AndroidPlatform(context))
      }
    }
    Python.getInstance().getModule("media_downloader")
  }

  fun getEngineInfo(): Map<String, Any?> {
    ensureSupportedRuntime()
    val result = pythonModule.callAttr(
      "engine_info",
      quickJsPath.absolutePath,
      ffmpegPath.absolutePath,
      ffmpegLibraryDirectory.absolutePath,
      pythonLibraryDirectory.absolutePath
    ).toString()
    return parseResult(result)
  }

  fun analyze(input: String): Map<String, Any?> {
    ensureSupportedRuntime()
    val url = normalizeYoutubeUrl(input)
    val result = pythonModule.callAttr(
      "analyze",
      url,
      quickJsPath.absolutePath,
      ffmpegPath.absolutePath,
      ffmpegLibraryDirectory.absolutePath,
      pythonLibraryDirectory.absolutePath
    ).toString()
    return parseResult(result)
  }

  fun download(
    input: String,
    formatId: String?,
    progressListener: MediaDownloadProgressListener? = null
  ): Map<String, Any?> = downloadWithControl(
    input,
    formatId,
    File(context.filesDir, "media-tools/${UUID.randomUUID()}"),
    progressListener,
    controlProvider = { "" },
    processingListener = {},
  )

  /**
   * Native-manager download: uses a stable per-job directory (so yt-dlp `.part`
   * and fragment checkpoints survive pause/process death) and polls a cooperative
   * control signal from the Python progress hook. Returns the engine map, which
   * contains `interrupted` = "pause"/"cancel" when the signal stopped the transfer.
   */
  fun downloadWithControl(
    input: String,
    formatId: String?,
    jobDirectory: File,
    progressListener: MediaDownloadProgressListener? = null,
    controlProvider: () -> String = { "" },
    processingListener: () -> Unit = {},
  ): Map<String, Any?> {
    ensureSupportedRuntime()
    val url = normalizeYoutubeUrl(input)
    if (!jobDirectory.isDirectory && !jobDirectory.mkdirs()) {
      throw CodedException(
        "ERR_MEDIA_STORAGE",
        "The app could not create a private download directory.",
        null
      )
    }

    val result = pythonModule.callAttr(
      "download",
      url,
      quickJsPath.absolutePath,
      ffmpegPath.absolutePath,
      ffmpegLibraryDirectory.absolutePath,
      pythonLibraryDirectory.absolutePath,
      jobDirectory.absolutePath,
      formatId,
      MediaDownloadProgressBridge(progressListener, controlProvider, processingListener)
    ).toString()
    val response = parseResult(result).toMutableMap()
    if (response.containsKey("interrupted")) {
      return response
    }
    val output = response["filePath"] as? String
      ?: throw CodedException("ERR_MEDIA_DOWNLOAD", "The download did not produce a file.", null)
    val file = File(output).canonicalFile
    val directoryPath = jobDirectory.canonicalPath + File.separator
    if (!file.canonicalPath.startsWith(directoryPath) || !file.isFile || file.length() <= 0L) {
      throw CodedException(
        "ERR_MEDIA_DOWNLOAD",
        "The downloaded media file could not be verified.",
        null
      )
    }
    response["fileUri"] = Uri.fromFile(file).toString()
    response.remove("filePath")
    return response
  }

  private val nativeLibraryDirectory: File
    get() = File(context.applicationInfo.nativeLibraryDir)

  private val quickJsPath: File
    get() = File(nativeLibraryDirectory, "libqjs.so")

  private val ffmpegPath: File
    get() = File(nativeLibraryDirectory, "libffmpeg.so")

  private val ffmpegLibraryDirectory: File
    get() = File(context.noBackupFilesDir, "youtubedl-android/packages/ffmpeg/usr/lib")

  private val pythonLibraryDirectory: File
    get() = File(context.noBackupFilesDir, "youtubedl-android/packages/python/usr/lib")

  private fun ensureSupportedRuntime() {
    if (Build.SUPPORTED_ABIS.none { it == "arm64-v8a" || it == "x86_64" }) {
      throw CodedException(
        "ERR_MEDIA_UNSUPPORTED_ABI",
        "The YouTube downloader requires a 64-bit Android device.",
        null
      )
    }
    try {
      YoutubeDL.init(context)
      FFmpeg.init(context)
    } catch (error: YoutubeDLException) {
      throw CodedException(
        "ERR_MEDIA_RUNTIME",
        "The YouTube downloader runtime could not be prepared.",
        error
      )
    }
    if (!quickJsPath.isFile || !quickJsPath.canExecute()) {
      throw CodedException(
        "ERR_MEDIA_JS_RUNTIME",
        "The required QuickJS runtime is missing or cannot be executed.",
        null
      )
    }
    if (!ffmpegPath.isFile || !ffmpegPath.canExecute()) {
      throw CodedException(
        "ERR_MEDIA_FFMPEG",
        "The required FFmpeg engine is missing or cannot be executed.",
        null
      )
    }
  }

  private fun normalizeYoutubeUrl(input: String): String {
    val value = input.trim()
    if (value.isEmpty() || value.length > 2048 || value.any(Char::isWhitespace)) {
      throw CodedException("ERR_MEDIA_INVALID_URL", "Enter a valid YouTube video URL.", null)
    }
    val candidate = if (SCHEME_REGEX.containsMatchIn(value)) value else "https://$value"
    val uri = try {
      java.net.URI(candidate)
    } catch (error: java.net.URISyntaxException) {
      throw CodedException("ERR_MEDIA_INVALID_URL", "Enter a valid YouTube video URL.", error)
    }
    val host = uri.host?.lowercase()?.removeSuffix(".")
    if (uri.scheme?.lowercase() != "https" || uri.userInfo != null || uri.port != -1 || host !in YOUTUBE_HOSTS) {
      throw CodedException("ERR_MEDIA_INVALID_URL", "Enter a valid YouTube video URL.", null)
    }

    val path = uri.path.orEmpty().trimEnd('/')
    val videoId = when {
      host == "youtu.be" || host == "www.youtu.be" -> path.removePrefix("/").takeIf { '/' !in it }
      path == "/watch" -> Uri.parse(candidate).getQueryParameter("v")
      path.startsWith("/shorts/") -> path.removePrefix("/shorts/").takeIf { '/' !in it }
      path.startsWith("/live/") -> path.removePrefix("/live/").takeIf { '/' !in it }
      path.startsWith("/embed/") -> path.removePrefix("/embed/").takeIf { '/' !in it }
      else -> null
    }
    if (videoId == null || !VIDEO_ID_REGEX.matches(videoId)) {
      throw CodedException("ERR_MEDIA_INVALID_URL", "Enter a valid YouTube video URL.", null)
    }
    return "https://www.youtube.com/watch?v=$videoId"
  }

  private fun parseResult(result: String): Map<String, Any?> {
    val value = try {
      JSONObject(result)
    } catch (error: JSONException) {
      throw CodedException(
        "ERR_MEDIA_ENGINE_RESPONSE",
        "The downloader engine returned an invalid response.",
        error
      )
    }
    if (value.has("error")) {
      val error = value.getJSONObject("error")
      throw CodedException(
        error.optString("code", "ERR_MEDIA_EXTRACTION"),
        error.optString("message", "The media could not be processed."),
        null
      )
    }
    return value.toValueMap()
  }

  private fun JSONObject.toValueMap(): Map<String, Any?> = buildMap {
    val keys = keys()
    while (keys.hasNext()) {
      val key = keys.next()
      put(key, this@toValueMap.get(key).toNativeValue())
    }
  }

  private fun Any?.toNativeValue(): Any? = when (this) {
    JSONObject.NULL -> null
    is JSONObject -> toValueMap()
    is JSONArray -> (0 until length()).map { get(it).toNativeValue() }
    else -> this
  }

  private companion object {
    val SCHEME_REGEX = Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE)
    val VIDEO_ID_REGEX = Regex("^[A-Za-z0-9_-]{11}$")
    val YOUTUBE_HOSTS = setOf(
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "music.youtube.com",
      "youtu.be",
      "www.youtu.be",
      "youtube-nocookie.com",
      "www.youtube-nocookie.com"
    )
  }
}
