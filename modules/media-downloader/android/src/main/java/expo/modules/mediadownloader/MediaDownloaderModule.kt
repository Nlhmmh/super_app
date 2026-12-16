package expo.modules.mediadownloader

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues
import expo.modules.mediadownloader.download.DownloadSettings
import expo.modules.mediadownloader.download.NativeDownloadManager

class MediaDownloaderModule : Module() {
  private val context by lazy {
    requireNotNull(appContext.reactContext).applicationContext
  }

  private val engine: MediaDownloaderEngine by lazy {
    MediaDownloaderEngine(context)
  }

  private val downloadManager: NativeDownloadManager by lazy {
    NativeDownloadManager.get(context).also { manager ->
      manager.eventListener = { job ->
        sendEvent("downloadJobChanged", job)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("MediaDownloader")
    Events("downloadProgress", "downloadJobChanged")

    AsyncFunction("getEngineInfo") {
      engine.getEngineInfo()
    }

    AsyncFunction("analyze") { url: String ->
      engine.analyze(url)
    }

    AsyncFunction("download") { url: String, formatId: String?, downloadId: String ->
      engine.download(url, formatId) { downloadedBytes, expectedBytes ->
        sendEvent(
          "downloadProgress",
          mapOf(
            "downloadId" to downloadId,
            "downloadedBytes" to downloadedBytes,
            "expectedBytes" to expectedBytes
          )
        )
      }
    }

    // Native download manager: authoritative execution, persistence and recovery.
    AsyncFunction("configureDownloads") { settings: Map<String, Any?> ->
      downloadManager.configure(settings.toDownloadSettings())
      downloadManager.list().map { it.toMap() }
    }

    AsyncFunction("enqueueDownload") { request: Map<String, Any?> ->
      downloadManager.enqueue(request).toMap()
    }

    AsyncFunction("pauseDownload") { downloadId: String ->
      downloadManager.pause(downloadId)
      downloadManager.get(downloadId)?.toMap()
    }

    AsyncFunction("resumeDownload") { downloadId: String ->
      downloadManager.resume(downloadId)
      downloadManager.get(downloadId)?.toMap()
    }

    AsyncFunction("cancelDownload") { downloadId: String ->
      downloadManager.cancel(downloadId)
      downloadManager.get(downloadId)?.toMap()
    }

    AsyncFunction("retryDownload") { downloadId: String ->
      downloadManager.retry(downloadId)
      downloadManager.get(downloadId)?.toMap()
    }

    AsyncFunction("getDownload") { downloadId: String ->
      downloadManager.get(downloadId)?.toMap()
    }

    AsyncFunction("getDownloads") {
      downloadManager.list().map { it.toMap() }
    }

    AsyncFunction("reconcileDownloads") {
      downloadManager.reconcile()
      downloadManager.list().map { it.toMap() }
    }

    AsyncFunction("removeDownloadJob") { downloadId: String ->
      downloadManager.remove(downloadId)
    }

    AsyncFunction("removeTerminalDownloadJobs") {
      downloadManager.removeTerminal()
    }

    AsyncFunction("publishToDownloads") { sourceUri: String, filename: String, mimeType: String ->
      MediaStoreDownloads.publish(context, sourceUri, filename, mimeType)
    }

    AsyncFunction("getDownloadInfo") { fileUri: String ->
      MediaStoreDownloads.getInfo(context, fileUri)
    }

    AsyncFunction("deleteDownload") { fileUri: String ->
      MediaStoreDownloads.delete(context, fileUri)
    }

    AsyncFunction("renameDownload") { fileUri: String, filename: String ->
      MediaStoreDownloads.rename(context, fileUri, filename)
    }

    AsyncFunction("shareDownload") { fileUri: String, filename: String, mimeType: String ->
      val activity = requireNotNull(appContext.currentActivity)
      MediaStoreDownloads.share(activity, fileUri, filename, mimeType)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openDownload") { fileUri: String, filename: String, mimeType: String ->
      val activity = requireNotNull(appContext.currentActivity)
      MediaStoreDownloads.open(activity, fileUri, filename, mimeType)
    }.runOnQueue(Queues.MAIN)
  }

  private fun Map<String, Any?>.toDownloadSettings(current: DownloadSettings = downloadManager.settings()): DownloadSettings =
    DownloadSettings(
      wifiOnly = (this["wifiOnly"] as? Boolean) ?: current.wifiOnly,
      progressNotifications = (this["progressNotifications"] as? Boolean) ?: current.progressNotifications,
      completionNotifications = (this["completionNotifications"] as? Boolean) ?: current.completionNotifications,
      failureNotifications = (this["failureNotifications"] as? Boolean) ?: current.failureNotifications,
      autoRecover = (this["autoRecover"] as? Boolean) ?: current.autoRecover,
      backgroundEnabled = (this["backgroundEnabled"] as? Boolean) ?: current.backgroundEnabled,
      maxRetries = (this["maxRetries"] as? Number)?.toInt()?.coerceIn(0, 10) ?: current.maxRetries,
      language = (this["language"] as? String)?.takeIf { it.isNotBlank() } ?: current.language,
    )
}
