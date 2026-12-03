package expo.modules.mediadownloader

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Queues

class MediaDownloaderModule : Module() {
  private val context by lazy {
    requireNotNull(appContext.reactContext).applicationContext
  }

  private val engine: MediaDownloaderEngine by lazy {
    MediaDownloaderEngine(context)
  }

  override fun definition() = ModuleDefinition {
    Name("MediaDownloader")

    AsyncFunction("getEngineInfo") {
      engine.getEngineInfo()
    }

    AsyncFunction("analyze") { url: String ->
      engine.analyze(url)
    }

    AsyncFunction("download") { url: String, formatId: String? ->
      engine.download(url, formatId)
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
}
