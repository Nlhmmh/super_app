package expo.modules.mediadownloader

import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MediaDownloaderEngineProofTest {
  @Test
  fun extractsMetadataAndDownloadsAndMergesAuthorizedVideo() {
    val context = InstrumentationRegistry.getInstrumentation().context
    val nativeLibraryDirectory = File(context.applicationInfo.nativeLibraryDir)
    val quickJs = File(nativeLibraryDirectory, "libqjs.so")
    val ffmpeg = File(nativeLibraryDirectory, "libffmpeg.so")
    assertTrue(
      "QuickJS missing at ${quickJs.absolutePath}; available=${nativeLibraryDirectory.list()?.toList()}",
      quickJs.isFile && quickJs.canExecute()
    )
    assertTrue("FFmpeg missing at ${ffmpeg.absolutePath}", ffmpeg.isFile && ffmpeg.canExecute())
    val engine = MediaDownloaderEngine(context)
    val status = engine.getEngineInfo()
    val ffmpegLibraries = File(context.noBackupFilesDir, "youtubedl-android/packages/ffmpeg/usr/lib")
    val pythonLibraries = File(context.noBackupFilesDir, "youtubedl-android/packages/python/usr/lib")
    val ffmpegProcess = ProcessBuilder(ffmpeg.absolutePath, "-version")
      .redirectErrorStream(true)
      .apply {
        environment()["LD_LIBRARY_PATH"] =
          "${ffmpegLibraries.absolutePath}:${pythonLibraries.absolutePath}:${nativeLibraryDirectory.absolutePath}:${environment()["LD_LIBRARY_PATH"].orEmpty()}"
      }
      .start()
    val ffmpegOutput = ffmpegProcess.inputStream.bufferedReader().use { it.readText() }
    val ffmpegExitCode = ffmpegProcess.waitFor()
    assertEquals("FFmpeg output: $ffmpegOutput", 0, ffmpegExitCode)

    assertEquals("engine info: $status", "2026.11.23", status["ytDlpVersion"])
    assertEquals("engine info: $status", "0.8.0", status["ytDlpEjsVersion"])
    assertTrue(status["quickJsAvailable"] as Boolean)
    assertTrue(status["ffmpegAvailable"] as Boolean)

    val video = "https://youtu.be/aqz-KE-bpKQ"
    val metadata = engine.analyze(video)
    assertEquals("aqz-KE-bpKQ", metadata["id"])
    assertNotNull(metadata["title"])
    val formats = metadata["formats"] as List<*>
    assertFalse(formats.isEmpty())
    val format = formats
      .asSequence()
      .mapNotNull { it as? Map<*, *> }
      .firstOrNull {
        val height = (it["height"] as? Number)?.toInt() ?: Int.MAX_VALUE
        val codec = it["videoCodec"] as? String
        height <= 360 && codec != null && codec != "none"
      }

    var progressUpdates = 0
    var downloadedBytes = 0L
    val result = engine.download(video, format?.get("formatId") as? String) { bytes, _ ->
      progressUpdates++
      downloadedBytes = maxOf(downloadedBytes, bytes)
    }
    assertTrue("The downloader did not report progress.", progressUpdates > 0)
    assertTrue("The downloader reported no bytes downloaded.", downloadedBytes > 0)
    val output = checkNotNull(Uri.parse(result["fileUri"] as String).path)
    assertTrue(File(output).isFile)
    assertTrue(File(output).length() > 0L)
  }
}
