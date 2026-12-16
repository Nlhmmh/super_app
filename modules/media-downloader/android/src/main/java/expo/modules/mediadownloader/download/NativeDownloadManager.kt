package expo.modules.mediadownloader.download

import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.StatFs
import android.util.Log
import expo.modules.mediadownloader.MediaStoreDownloads
import expo.modules.mediadownloader.download.engines.DirectHttpDownloadEngine
import expo.modules.mediadownloader.download.engines.YtDlpDownloadEngine
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Authoritative native download execution owner.
 *
 * Runs on a single background executor (one active transfer, serialized state
 * transitions). Persists every critical transition to [DownloadJobStore] before
 * notifying listeners/UI. Continues while React Native is inactive; the
 * foreground service keeps the process eligible. React simulators-only state
 * (JavaScript timers, component lifecycle) is never consulted here.
 */
class NativeDownloadManager private constructor(context: Context) {
  private val appContext = context.applicationContext
  private val store = DownloadJobStore(appContext)
  private val notifications = DownloadNotificationManager(appContext)
  private val directEngine = DirectHttpDownloadEngine()
  private val ytDlpEngine by lazy { YtDlpDownloadEngine(appContext) }
  private val executor = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "media-download").apply { isDaemon = true }
  }
  private val lock = Any()
  private val pumpScheduled = AtomicBoolean(false)

  @Volatile private var activeId: String? = null
  @Volatile private var activePhase: String? = null
  @Volatile private var controlSignal: String = ""
  @Volatile private var activeTracker: DownloadProgressTracker? = null
  @Volatile var eventListener: ((Map<String, Any?>) -> Unit)? = null

  // MARK: - public API (called from the Expo module, service, worker, receiver)

  fun configure(settings: DownloadSettings) {
    DownloadSettingsStore.save(appContext, settings)
    notifications.ensureChannels()
    scheduleRecovery()
  }

  fun settings(): DownloadSettings = DownloadSettingsStore.load(appContext)

  fun enqueue(request: Map<String, Any?>): DownloadJob {
    val id = (request["id"] as? String)?.takeIf { it.isNotBlank() }
      ?: UUID.randomUUID().toString()
    synchronized(lock) {
      store.get(id)?.let { return it }
    }
    fun str(key: String, fallback: String = ""): String =
      (request[key] as? String)?.takeIf { it.isNotBlank() } ?: fallback
    fun longOrNull(key: String): Long? = (request[key] as? Number)?.toLong()
    val startPaused = request["startPaused"] as? Boolean ?: false
    val now = System.currentTimeMillis()
    val job = DownloadJob(
      id = id,
      provider = str("provider", "direct"),
      formatId = request["formatId"] as? String,
      sourceUrl = str("sourceUrl"),
      downloadUrl = str("downloadUrl", str("sourceUrl")),
      filename = sanitizeFilename(str("filename", "media")),
      mimeType = str("mimeType", "application/octet-stream"),
      mediaType = str("mediaType", "video"),
      expectedBytes = longOrNull("expectedBytes"),
      downloadedBytes = 0L,
      status = if (startPaused) DownloadStatus.PAUSED else DownloadStatus.QUEUED,
      fileUri = null,
      partialPath = partialDir(id).absolutePath,
      etag = request["etag"] as? String,
      lastModified = request["lastModified"] as? String,
      retryCount = 0,
      nextRetryAt = null,
      resumeSupported = false,
      errorCode = null,
      error = null,
      createdAt = now,
      updatedAt = now,
      completedAt = null,
    )
    synchronized(lock) { store.upsert(job) }
    emit(job)
    if (!startPaused) {
      startForegroundServiceIfNeeded()
      schedulePump()
    }
    return job
  }

  fun get(id: String): DownloadJob? = store.get(id)

  fun list(): List<DownloadJob> = store.list()

  fun pause(id: String) {
    synchronized(lock) {
      val job = store.get(id) ?: return
      when {
        activeId == id && activePhase == DownloadStatus.PROCESSING -> {
          // FFmpeg merging cannot be interrupted safely; leave it running.
          return
        }
        activeId == id -> {
          controlSignal = "pause"
          directEngine.activeConnection?.disconnect()
        }
        job.status == DownloadStatus.QUEUED ||
          job.status == DownloadStatus.WAITING_FOR_NETWORK -> {
          transitionLocked(job, DownloadStatus.PAUSED)
        }
        else -> return
      }
    }
  }

  fun resume(id: String) {
    synchronized(lock) {
      val job = store.get(id) ?: return
      if (!job.canResume() && job.status != DownloadStatus.INTERRUPTED) return
      val resumed = job.copy(nextRetryAt = null, error = null, errorCode = null)
      transitionLocked(resumed, DownloadStatus.QUEUED)
    }
    startForegroundServiceIfNeeded()
    schedulePump()
  }

  fun cancel(id: String) {
    synchronized(lock) {
      val job = store.get(id) ?: return
      if (job.status == DownloadStatus.COMPLETED || job.status == DownloadStatus.CANCELLED) return
      if (activeId == id) {
        // Cooperative: engines poll this; yt-dlp polling happens on progress
        // ticks, and during FFmpeg processing the result is discarded instead
        // of being published (see runJob).
        controlSignal = "cancel"
        directEngine.activeConnection?.disconnect()
      } else {
        deletePartial(job)
        val cancelled = job.copy(downloadedBytes = 0L, error = null, errorCode = null)
        transitionLocked(cancelled, DownloadStatus.CANCELLED)
        notifications.dismiss(id)
      }
    }
  }

  fun retry(id: String) {
    synchronized(lock) {
      val job = store.get(id) ?: return
      if (job.status != DownloadStatus.FAILED && job.status != DownloadStatus.CANCELLED) return
      val retried = job.copy(
        retryCount = 0,
        nextRetryAt = null,
        error = null,
        errorCode = null,
        fileUri = null,
        downloadedBytes = if (job.provider == "direct") job.downloadedBytes else 0L,
      )
      transitionLocked(retried, DownloadStatus.QUEUED)
      notifications.dismissResult(id)
    }
    startForegroundServiceIfNeeded()
    schedulePump()
  }

  /** Removes the native record (and partial files); completed media deletion is owned by the caller. */
  fun remove(id: String) {
    synchronized(lock) {
      val job = store.get(id) ?: return
      if (activeId == id) {
        controlSignal = "cancel"
        directEngine.activeConnection?.disconnect()
      }
      deletePartial(job)
      store.delete(id)
    }
    notifications.dismiss(id)
    notifications.dismissResult(id)
  }

  fun removeTerminal() {
    val ids = store.list().filter { it.status in DownloadStatus.TERMINAL || it.status == DownloadStatus.FAILED }
      .map { it.id }
    ids.forEach { remove(it) }
  }

  /**
   * Recovery pass: reconnect to jobs this process is already executing, restore
   * queued/interrupted work, keep paused/cancelled/completed untouched, and
   * reschedule work that is waiting for an eligible network.
   */
  fun reconcile() {
    notifications.ensureChannels()
    synchronized(lock) {
      for (job in store.list()) {
        when (job.status) {
          DownloadStatus.PAUSED, DownloadStatus.CANCELLED, DownloadStatus.COMPLETED,
          DownloadStatus.QUEUED, DownloadStatus.WAITING_FOR_NETWORK, DownloadStatus.FAILED -> Unit
          DownloadStatus.PREPARING, DownloadStatus.DOWNLOADING, DownloadStatus.PROCESSING,
          DownloadStatus.FINALIZING, DownloadStatus.RECOVERING, DownloadStatus.INTERRUPTED -> {
            if (activeId == job.id) {
              // Still executing in this process; do not duplicate it.
              continue
            }
            val recovered = job.copy(
              status = DownloadStatus.INTERRUPTED,
              errorCode = DownloadRetryPolicy.ERROR_NETWORK,
              error = "Recovered after an interruption.",
            )
            val interrupted = recovered.withStatus(DownloadStatus.RECOVERING)
            store.upsert(interrupted)
            emit(interrupted)
            val queued = interrupted.copy(error = null, errorCode = null, nextRetryAt = null)
            transitionLocked(queued, DownloadStatus.QUEUED)
          }
          else -> Unit
        }
      }
    }
    if (settings().autoRecover) {
      startForegroundServiceIfNeeded()
      schedulePump()
    }
  }

  fun hasRunningJob(): Boolean = activeId != null

  fun activeJobSnapshot(): DownloadJob? = activeId?.let { store.get(it) }

  // MARK: - recovery scheduling

  fun scheduleRecovery() {
    try {
      DownloadRecoveryWorker.enqueue(appContext)
    } catch (error: Exception) {
      Log.w(TAG, "Could not schedule recovery work", error)
    }
  }

  fun scheduleRetry(delayMs: Long) {
    try {
      DownloadRecoveryWorker.enqueueDelayed(appContext, delayMs.coerceIn(1_000L, 15 * 60_000L))
    } catch (error: Exception) {
      Log.w(TAG, "Could not schedule retry work", error)
    }
  }

  private fun registerNetworkCallbackOnce() {
    if (networkCallbackRegistered) return
    synchronized(lock) {
      if (networkCallbackRegistered) return
      networkCallbackRegistered = true
    }
    try {
      val connectivity = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
      connectivity.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
          if (settings().autoRecover) {
            executor.execute { reconcile() }
          }
        }
      })
    } catch (error: Exception) {
      Log.w(TAG, "Could not register network callback", error)
    }
  }

  @Volatile private var networkCallbackRegistered = false

  // MARK: - execution pump

  private fun schedulePump() {
    if (!pumpScheduled.compareAndSet(false, true)) return
    executor.execute {
      try {
        registerNetworkCallbackOnce()
        pumpLoop()
      } finally {
        pumpScheduled.set(false)
        // The pump drained the queue; make sure no foreground service (and its
        // notification) is left running with nothing to show.
        stopServiceIfIdle()
      }
    }
  }

  private fun pumpLoop() {
    while (true) {
      val next = synchronized(lock) { store.nextQueued(System.currentTimeMillis()) } ?: return
      if (!runJob(next)) {
        // Job ended in a waiting/retry state; the loop re-checks eligibility.
        // Avoid a busy spin when only future retries remain.
        val upcoming = synchronized(lock) { store.nextQueued(Long.MAX_VALUE) }
        if (upcoming == null) return
      }
    }
  }

  /** Returns true when the job reached a state where the next queued job may run immediately. */
  private fun runJob(queuedJob: DownloadJob): Boolean {
    val settings = settings()
    val job = synchronized(lock) {
      store.get(queuedJob.id) ?: return false
    }
    if (job.status != DownloadStatus.QUEUED) return true

    if (!networkEligible(settings)) {
      synchronized(lock) {
        val waiting = job.copy(errorCode = DownloadRetryPolicy.ERROR_NETWORK, error = networkWaitMessage(settings))
        transitionLocked(waiting, DownloadStatus.WAITING_FOR_NETWORK)
      }
      scheduleRecovery()
      return false
    }

    val total = job.expectedBytes
    if (total != null && total > 0L) {
      val available = availableBytes()
      if (available >= 0L && available < total + EXTRA_STORAGE_BYTES) {
        failJob(job, DownloadRetryPolicy.ERROR_STORAGE, "There is not enough free storage for this file.", retryable = false)
        return true
      }
    }

    synchronized(lock) {
      activeId = job.id
      activePhase = DownloadStatus.PREPARING
      controlSignal = ""
    }
    val tracker = DownloadProgressTracker()
    activeTracker = tracker
    try {
      synchronized(lock) {
        val current = store.get(job.id) ?: return true
        transitionLocked(current.copy(error = null, errorCode = null), DownloadStatus.PREPARING)
      }
      val result: EngineOutcome = if (job.provider == "youtube") {
        runYtDlp(job, tracker)
      } else {
        runDirect(job, tracker)
      }
      return when (result) {
        is EngineOutcome.Completed -> {
          finalizeJob(result.job, result)
          true
        }
        is EngineOutcome.Paused -> true
        is EngineOutcome.Cancelled -> true
        is EngineOutcome.Waiting -> false
      }
    } catch (signal: DownloadInterruptedSignal) {
      return handleInterruption(job.id, signal.signal)
    } catch (failure: DownloadFailure) {
      failJob(job, failure.code, failure.message ?: "The download failed.", failure.retryable, failure)
      return true
    } catch (error: Exception) {
      failJob(job, DownloadRetryPolicy.ERROR_UNKNOWN, "The download failed unexpectedly.", retryable = true, error)
      return true
    } finally {
      synchronized(lock) {
        if (activeId == job.id) {
          activeId = null
          activePhase = null
          controlSignal = ""
        }
      }
      activeTracker = null
      stopServiceIfIdle()
    }
  }

  private sealed interface EngineOutcome {
    data class Completed(
      val job: DownloadJob,
      val sourceFile: File,
      val filename: String,
      val mimeType: String,
      val sizeBytes: Long,
    ) : EngineOutcome
    data object Paused : EngineOutcome
    data object Cancelled : EngineOutcome
    data object Waiting : EngineOutcome
  }

  private fun runDirect(job: DownloadJob, tracker: DownloadProgressTracker): EngineOutcome {
    synchronized(lock) {
      val current = store.get(job.id) ?: throw DownloadInterruptedSignal("pause")
      transitionLocked(current, DownloadStatus.DOWNLOADING)
      activePhase = DownloadStatus.DOWNLOADING
    }
    val partialFile = partialFileFor(job)
    var lastPersistMs = 0L
    var lastEmitMs = 0L
    try {
      val result = directEngine.download(
        url = job.downloadUrl,
        partialFile = partialFile,
        savedEtag = job.etag,
        savedLastModified = job.lastModified,
        controlState = { controlSignal },
        callback = object : DirectHttpDownloadEngine.ProgressCallback {
          override fun onProgress(downloadedBytes: Long, totalBytes: Long?, resumeSupported: Boolean) {
            val snapshot = tracker.onProgress(downloadedBytes, totalBytes)
            val now = System.currentTimeMillis()
            synchronized(lock) {
              val current = store.get(job.id) ?: return
              if (current.status != DownloadStatus.DOWNLOADING) return
              val updated = current.copy(
                downloadedBytes = downloadedBytes,
                expectedBytes = totalBytes ?: current.expectedBytes,
                etag = current.etag,
                resumeSupported = resumeSupported,
                updatedAt = now,
              )
              if (now - lastPersistMs >= 2_000L || now - lastEmitMs >= 250L) {
                store.upsert(updated)
              }
              if (now - lastEmitMs >= 250L) {
                lastEmitMs = now
                emit(updated, snapshot)
                notifications.showProgress(updated, snapshot)
              }
              if (now - lastPersistMs >= 2_000L) lastPersistMs = now
            }
          }
        },
      )
      val persisted = synchronized(lock) { store.get(job.id) }
      val finalJob = (persisted ?: job).copy(
        downloadedBytes = result.file.length(),
        expectedBytes = result.totalBytes ?: persisted?.expectedBytes,
        etag = result.etag,
        lastModified = result.lastModified,
        resumeSupported = result.resumeSupported,
      )
      synchronized(lock) { store.upsert(finalJob) }
      if (controlSignal == "cancel") throw DownloadInterruptedSignal("cancel")
      if (controlSignal == "pause") throw DownloadInterruptedSignal("pause")
      if (!result.file.isFile || result.file.length() <= 0L) {
        throw DownloadFailure(DownloadRetryPolicy.ERROR_CORRUPT, false, "The server returned an empty file.")
      }
      val expected = result.totalBytes
      if (expected != null && expected > 0L && result.file.length() != expected) {
        throw DownloadFailure(DownloadRetryPolicy.ERROR_CORRUPT, true, "The downloaded file size did not match the server response.")
      }
      return EngineOutcome.Completed(finalJob, result.file, job.filename, job.mimeType, result.file.length())
    } catch (error: DownloadFailure) {
      if (error.code == DownloadRetryPolicy.ERROR_NETWORK) {
        synchronized(lock) {
          val current = store.get(job.id)
          if (current != null && current.status == DownloadStatus.DOWNLOADING) {
            val waiting = current.copy(
              downloadedBytes = if (partialFile.isFile) partialFile.length() else current.downloadedBytes,
              errorCode = error.code,
              error = error.message,
            )
            transitionLocked(waiting, DownloadStatus.WAITING_FOR_NETWORK)
          }
        }
        scheduleRecovery()
        return EngineOutcome.Waiting
      }
      throw error
    }
  }

  private fun runYtDlp(job: DownloadJob, tracker: DownloadProgressTracker): EngineOutcome {
    synchronized(lock) {
      val current = store.get(job.id) ?: throw DownloadInterruptedSignal("pause")
      transitionLocked(current, DownloadStatus.DOWNLOADING)
      activePhase = DownloadStatus.DOWNLOADING
    }
    if (job.formatId.isNullOrBlank()) {
      throw DownloadFailure(
        DownloadRetryPolicy.ERROR_UNSUPPORTED_FORMAT, false,
        "The selected YouTube format is missing. Analyze the video again.",
      )
    }
    val jobDir = partialDir(job.id)
    var lastEmitMs = 0L
    var lastPersistMs = 0L
    val result = ytDlpEngine.download(
      url = job.downloadUrl,
      formatId = job.formatId,
      jobDirectory = jobDir,
      controlState = { controlSignal },
      onProgress = { downloaded, expected ->
        val snapshot = tracker.onProgress(downloaded, expected)
        val now = System.currentTimeMillis()
        if (now - lastEmitMs < 250L) return@download
        lastEmitMs = now
        synchronized(lock) {
          val current = store.get(job.id) ?: return@synchronized
          if (current.status != DownloadStatus.DOWNLOADING) return@synchronized
          val updated = current.copy(
            downloadedBytes = downloaded,
            expectedBytes = expected ?: current.expectedBytes,
            updatedAt = now,
          )
          if (now - lastPersistMs >= 2_000L) {
            store.upsert(updated)
            lastPersistMs = now
          }
          emit(updated, snapshot)
          notifications.showProgress(updated, snapshot)
        }
      },
      onProcessing = {
        synchronized(lock) {
          val current = store.get(job.id)
          if (current != null && current.status == DownloadStatus.DOWNLOADING) {
            activePhase = DownloadStatus.PROCESSING
            transitionLocked(current, DownloadStatus.PROCESSING)
            notifications.showProgress(store.get(job.id) ?: current, null)
          }
        }
      },
    )
    val persisted = synchronized(lock) { store.get(job.id) } ?: job
    if (controlSignal == "cancel") {
      result.file.delete()
      throw DownloadInterruptedSignal("cancel")
    }
    if (controlSignal == "pause") {
      // Pause arrived while processing finished; downloading already settled a
      // complete source file, so finalize rather than losing it as "paused".
      // (canPause is false during processing.)
    }
    val finalJob = persisted.copy(
      downloadedBytes = result.sizeBytes,
      expectedBytes = result.sizeBytes,
      mimeType = result.mimeType,
    )
    val extension = result.filename.substringAfterLast(".", "").takeIf { it.length in 2..5 } ?: "mkv"
    val title = sanitizeFilename(result.file.nameWithoutExtensionFor(job))
    val filename = if (title.contains(".")) title else "$title.$extension"
    return EngineOutcome.Completed(finalJob, result.file, filename, result.mimeType, result.sizeBytes)
  }

  private fun File.nameWithoutExtensionFor(job: DownloadJob): String =
    job.filename.substringBeforeLast(".", job.filename)

  private fun finalizeJob(sourceJob: DownloadJob, outcome: EngineOutcome.Completed) {
    synchronized(lock) {
      val current = store.get(sourceJob.id) ?: return
      transitionLocked(current.copy(mimeType = outcome.mimeType, filename = current.filename), DownloadStatus.FINALIZING)
    }
    try {
      val stored = MediaStoreDownloads.publish(
        appContext,
        Uri.fromFile(outcome.sourceFile).toString(),
        outcome.filename,
        outcome.mimeType,
      )
      val storedUri = stored["fileUri"] as? String
      val storedName = stored["filename"] as? String ?: outcome.filename
      val storedSize = (stored["sizeBytes"] as? Number)?.toLong() ?: outcome.sizeBytes
      synchronized(lock) {
        val current = store.get(sourceJob.id) ?: return
        val completed = current.copy(
          filename = storedName,
          mimeType = outcome.mimeType,
          fileUri = storedUri,
          downloadedBytes = storedSize,
          expectedBytes = storedSize,
        ).withStatus(DownloadStatus.COMPLETED)
        store.upsert(completed)
        emit(completed)
        notifications.showCompleted(completed)
      }
      // Partial cleanup only after successful publication and persistence.
      outcome.sourceFile.delete()
      deletePartialFiles(sourceJob, keepCompletedSource = false)
    } catch (error: Exception) {
      synchronized(lock) {
        val current = store.get(sourceJob.id)
        if (current != null && current.status == DownloadStatus.FINALIZING) {
          transitionLocked(
            current.copy(errorCode = DownloadRetryPolicy.ERROR_PROCESSING, error = "The completed file could not be saved to Downloads."),
            DownloadStatus.FAILED,
          )
        }
      }
      notifications.showFailed(store.get(sourceJob.id) ?: sourceJob)
    }
  }

  private fun handleInterruption(jobId: String, signal: String): Boolean {
    synchronized(lock) {
      val current = store.get(jobId) ?: return true
      val partial = partialFileFor(current)
      val savedBytes = if (partial.isFile) partial.length() else current.downloadedBytes
      if (signal == "cancel") {
        deletePartial(current)
        val cancelled = current.copy(downloadedBytes = 0L, error = null, errorCode = null)
        transitionLocked(cancelled, DownloadStatus.CANCELLED)
        notifications.dismiss(jobId)
      } else {
        val paused = current.copy(downloadedBytes = savedBytes, error = null, errorCode = null)
        transitionLocked(paused, DownloadStatus.PAUSED)
        notifications.showProgress(store.get(jobId) ?: paused, activeTracker?.snapshot(savedBytes, paused.expectedBytes))
      }
    }
    return true
  }

  private fun failJob(
    job: DownloadJob,
    code: String,
    message: String,
    retryable: Boolean,
    cause: Throwable? = null,
  ) {
    if (cause != null) Log.w(TAG, "Download ${job.id} failed ($code)", cause)
    val settings = settings()
    synchronized(lock) {
      val current = store.get(job.id) ?: return
      if (current.status == DownloadStatus.COMPLETED || current.status == DownloadStatus.CANCELLED) return
      val retryableNow = retryable && DownloadRetryPolicy.isRetryable(code) &&
        current.retryCount < settings.maxRetries && settings.autoRecover
      if (retryableNow) {
        val nextCount = current.retryCount + 1
        val delay = DownloadRetryPolicy.backoffMs(nextCount)
        val requeued = current.copy(
          retryCount = nextCount,
          nextRetryAt = System.currentTimeMillis() + delay,
          errorCode = code,
          error = message,
        )
        transitionLocked(requeued, DownloadStatus.QUEUED)
        scheduleRetry(delay)
      } else {
        val failedJob = current.copy(errorCode = code, error = message, nextRetryAt = null)
        transitionLocked(failedJob, DownloadStatus.FAILED)
        notifications.showFailed(store.get(job.id) ?: failedJob)
      }
    }
  }

  // MARK: - helpers

  /** Persist-then-notify transition. Caller must hold [lock]. */
  private fun transitionLocked(job: DownloadJob, newStatus: String): DownloadJob? {
    if (!DownloadStatus.canTransition(job.status, newStatus)) {
      Log.w(TAG, "Rejected invalid transition ${job.status} -> $newStatus for ${job.id}")
      return null
    }
    val updated = job.withStatus(newStatus)
    store.upsert(updated)
    emit(updated, activeTracker?.snapshot(updated.downloadedBytes, updated.expectedBytes))
    notifications.showProgress(updated, activeTracker?.snapshot(updated.downloadedBytes, updated.expectedBytes))
    return updated
  }

  private fun emit(job: DownloadJob, snapshot: DownloadProgressTracker.Snapshot? = null) {
    try {
      eventListener?.invoke(job.toMap(snapshot))
    } catch (error: Exception) {
      Log.w(TAG, "Download event listener failed", error)
    }
  }

  private fun networkEligible(settings: DownloadSettings): Boolean {
    val connectivity = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val network = connectivity.activeNetwork ?: return false
    val capabilities = connectivity.getNetworkCapabilities(network) ?: return false
    if (!capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return false
    if (settings.wifiOnly && !capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return false
    return true
  }

  private fun networkWaitMessage(settings: DownloadSettings): String =
    if (settings.wifiOnly) "Waiting for a Wi-Fi connection." else "Waiting for a network connection."

  private fun availableBytes(): Long = try {
    StatFs(appContext.filesDir.absolutePath).availableBytes
  } catch (_: Exception) {
    -1L
  }

  private fun partialDir(id: String): File =
    File(appContext.filesDir, "media-downloads-partial/$id").apply { mkdirs() }

  private fun partialFileFor(job: DownloadJob): File {
    val dir = job.partialPath?.let { File(it) } ?: partialDir(job.id)
    return File(dir, "media.part")
  }

  private fun deletePartial(job: DownloadJob) = deletePartialFiles(job, keepCompletedSource = false)

  private fun deletePartialFiles(job: DownloadJob, keepCompletedSource: Boolean) {
    try {
      val dir = job.partialPath?.let { File(it) } ?: File(appContext.filesDir, "media-downloads-partial/${job.id}")
      if (dir.isDirectory) {
        dir.listFiles()?.forEach { it.deleteRecursively() }
      }
    } catch (error: Exception) {
      Log.w(TAG, "Could not clean partial files for ${job.id}", error)
    }
  }

  private fun sanitizeFilename(input: String): String {
    val safe = input
      .replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_")
      .trim()
      .trim('.', ' ')
      .take(180)
    return safe.ifBlank { "media" }
  }

  private val serviceStartRequested = AtomicBoolean(false)

  /** Called by the foreground service when it stops, so it can be started again later. */
  fun onServiceStopped() {
    serviceStartRequested.set(false)
  }

  private fun startForegroundServiceIfNeeded() {
    if (!settings().backgroundEnabled) return
    // Never start the service without eligible work: with no job to show, the
    // service previously posted an empty placeholder notification that lingered
    // next to the real progress notification for the rest of the session.
    val hasWork = activeId != null ||
      synchronized(lock) { store.nextQueued(System.currentTimeMillis()) != null }
    if (!hasWork) return
    // The service's own reconcile() also reaches this path; without this guard
    // it would re-deliver start intents to itself indefinitely.
    if (!serviceStartRequested.compareAndSet(false, true)) return
    try {
      val intent = Intent(appContext, DownloadForegroundService::class.java)
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
        appContext.startForegroundService(intent)
      } else {
        appContext.startService(intent)
      }
    } catch (error: Exception) {
      serviceStartRequested.set(false)
      // Android may reject background FGS starts; queued jobs stay persisted and
      // recovery (module init, foreground reconcile, network callback, worker)
      // resumes them when a foreground start is legally possible.
      Log.w(TAG, "Could not start download foreground service", error)
    }
  }

  private fun stopServiceIfIdle() {
    executor.execute {
      val anyQueued = synchronized(lock) {
        store.list().any { it.status == DownloadStatus.QUEUED || it.status == DownloadStatus.DOWNLOADING }
      }
      if (!anyQueued && activeId == null) {
        serviceStartRequested.set(false)
        try {
          appContext.stopService(Intent(appContext, DownloadForegroundService::class.java))
        } catch (error: Exception) {
          Log.w(TAG, "Could not stop download service", error)
        }
      }
    }
  }

  companion object {
    private const val TAG = "MediaDownloadManager"
    private const val EXTRA_STORAGE_BYTES = 16L * 1024L * 1024L

    @Volatile private var instance: NativeDownloadManager? = null

    fun get(context: Context): NativeDownloadManager =
      instance ?: synchronized(this) {
        instance ?: NativeDownloadManager(context.applicationContext).also { instance = it }
      }
  }
}
