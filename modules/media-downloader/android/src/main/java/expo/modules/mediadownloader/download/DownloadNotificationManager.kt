package expo.modules.mediadownloader.download

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import java.util.Locale

/** Native download notifications; never depends on the JavaScript runtime. */
class DownloadNotificationManager(context: Context) {
  private val appContext = context.applicationContext
  private val notificationManager =
    appContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  /** Context localized with the persisted app language from download settings. */
  private fun localizedContext(): Context {
    val language = DownloadSettingsStore.load(appContext).language
    val locale = try {
      Locale.forLanguageTag(language.replace("_", "-"))
    } catch (_: Exception) {
      Locale.ENGLISH
    }
    val config = Configuration(appContext.resources.configuration)
    config.setLocale(locale)
    return appContext.createConfigurationContext(config)
  }

  private fun text(resId: Int, vararg args: Any): String {
    val raw = localizedContext().getString(resId)
    return if (args.isEmpty()) raw else String.format(locale(), raw, *args)
  }

  private fun locale(): Locale = localizedContext().resources.configuration.locales[0]

  fun ensureChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val progress = NotificationChannel(
      CHANNEL_PROGRESS,
      text(expo.modules.mediadownloader.R.string.dl_progress_channel),
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = "Super App media downloads"
      setSound(null, null)
      enableVibration(false)
    }
    val result = NotificationChannel(
      CHANNEL_RESULT,
      text(expo.modules.mediadownloader.R.string.dl_result_channel),
      NotificationManager.IMPORTANCE_DEFAULT,
    ).apply {
      setSound(null, null)
      enableVibration(false)
    }
    notificationManager.createNotificationChannel(progress)
    notificationManager.createNotificationChannel(result)
  }

  private fun notificationId(jobId: String): Int =
    PROGRESS_ID_BASE + (kotlin.math.abs(jobId.hashCode()) % 10_000)

  /** The foreground-service notification reuses the active job's progress id. */
  fun progressNotificationId(jobId: String): Int = notificationId(jobId)

  private fun resultNotificationId(jobId: String): Int = notificationId(jobId) + 20_000

  fun buildProgressNotification(
    job: DownloadJob,
    snapshot: DownloadProgressTracker.Snapshot?,
  ): Notification {
    ensureChannels()
    val settings = DownloadSettingsStore.load(appContext)
    val titleRes = when (job.status) {
      DownloadStatus.PAUSED -> expo.modules.mediadownloader.R.string.dl_paused_title
      DownloadStatus.WAITING_FOR_NETWORK -> expo.modules.mediadownloader.R.string.dl_waiting_title
      DownloadStatus.PROCESSING, DownloadStatus.FINALIZING ->
        expo.modules.mediadownloader.R.string.dl_processing_title
      else -> expo.modules.mediadownloader.R.string.dl_progress_title
    }
    val percent = snapshot?.progress ?: DownloadJob.progressRatio(job.downloadedBytes, job.expectedBytes)
    val builder = NotificationCompat.Builder(appContext, CHANNEL_PROGRESS)
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle(text(titleRes, job.filename))
      .setContentText(progressText(job, snapshot))
      .setContentIntent(contentIntent(job, completed = false))
      .setOngoing(job.status == DownloadStatus.DOWNLOADING || job.status == DownloadStatus.PREPARING)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)

    if (job.status == DownloadStatus.PROCESSING || job.status == DownloadStatus.FINALIZING) {
      builder.setProgress(0, 0, true)
    } else if (percent != null) {
      builder.setProgress(100, (percent * 100).toInt().coerceIn(0, 100), false)
    } else {
      builder.setProgress(0, 0, true)
    }

    if (settings.progressNotifications || job.status == DownloadStatus.DOWNLOADING) {
      when {
        job.canPause() && job.status == DownloadStatus.DOWNLOADING ->
          builder.addAction(actionIntent(ACTION_PAUSE, job.id, expo.modules.mediadownloader.R.string.dl_action_pause))
        job.canResume() ->
          builder.addAction(actionIntent(ACTION_RESUME, job.id, expo.modules.mediadownloader.R.string.dl_action_resume))
      }
      if (job.canCancel()) {
        builder.addAction(actionIntent(ACTION_CANCEL, job.id, expo.modules.mediadownloader.R.string.dl_action_cancel))
      }
    }
    return builder.build()
  }

  fun showProgress(job: DownloadJob, snapshot: DownloadProgressTracker.Snapshot?) {
    val settings = DownloadSettingsStore.load(appContext)
    if (!settings.progressNotifications && job.status != DownloadStatus.DOWNLOADING) return
    notificationManager.notify(notificationId(job.id), buildProgressNotification(job, snapshot))
  }

  fun showCompleted(job: DownloadJob) {
    val settings = DownloadSettingsStore.load(appContext)
    if (!settings.completionNotifications) {
      dismiss(job.id)
      return
    }
    ensureChannels()
    val notification = NotificationCompat.Builder(appContext, CHANNEL_RESULT)
      .setSmallIcon(android.R.drawable.stat_sys_download_done)
      .setContentTitle(text(expo.modules.mediadownloader.R.string.dl_completed_title))
      .setContentText(job.filename)
      .setContentIntent(contentIntent(job, completed = true))
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .build()
    notificationManager.notify(resultNotificationId(job.id), notification)
    dismiss(job.id)
  }

  fun showFailed(job: DownloadJob) {
    val settings = DownloadSettingsStore.load(appContext)
    if (!settings.failureNotifications) {
      dismiss(job.id)
      return
    }
    ensureChannels()
    val builder = NotificationCompat.Builder(appContext, CHANNEL_RESULT)
      .setSmallIcon(android.R.drawable.stat_notify_error)
      .setContentTitle(text(expo.modules.mediadownloader.R.string.dl_failed_title))
      .setContentText(job.filename)
      .setContentIntent(contentIntent(job, completed = false))
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
    if (job.status == DownloadStatus.FAILED) {
      builder.addAction(actionIntent(ACTION_RETRY, job.id, expo.modules.mediadownloader.R.string.dl_action_retry))
    }
    notificationManager.notify(resultNotificationId(job.id), builder.build())
    dismiss(job.id)
  }

  fun dismiss(jobId: String) {
    notificationManager.cancel(notificationId(jobId))
  }

  fun dismissResult(jobId: String) {
    notificationManager.cancel(resultNotificationId(jobId))
  }

  private fun progressText(job: DownloadJob, snapshot: DownloadProgressTracker.Snapshot?): String {
    val parts = mutableListOf<String>()
    val total = snapshot?.progress?.let { job.expectedBytes } ?: job.expectedBytes
    if (job.downloadedBytes > 0L || total != null) {
      val downloaded = formatBytes(job.downloadedBytes)
      val totalText = formatBytes(total)
      parts.add(if (total != null) "$downloaded / $totalText" else downloaded)
    }
    val speed = snapshot?.speedBytesPerSecond
    val eta = snapshot?.etaSeconds
    if (speed != null && speed > 0L && job.status == DownloadStatus.DOWNLOADING) {
      parts.add("${formatBytes(speed)}/s")
    }
    if (eta != null && eta >= 0L) {
      parts.add(text(expo.modules.mediadownloader.R.string.dl_eta, formatDuration(eta)))
    }
    return parts.joinToString(" · ")
  }

  /** Mirrors formatRemainingDuration in utils/media-tools/downloadProgress.ts. */
  private fun formatDuration(totalSeconds: Long): String {
    if (totalSeconds <= 0L) return "0s"
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val secs = totalSeconds % 60
    val parts = mutableListOf<String>()
    if (hours > 0L) parts.add("${hours}h")
    if (minutes > 0L) parts.add("${minutes}m")
    if (secs > 0L) parts.add("${secs}s")
    return parts.joinToString(" ").ifEmpty { "0s" }
  }

  private fun formatBytes(bytes: Long?): String {
    if (bytes == null || bytes < 0L) return "?"
    if (bytes < 1024L) return "$bytes B"
    val units = arrayOf("KB", "MB", "GB", "TB")
    var value = bytes.toDouble() / 1024.0
    var unit = 0
    while (value >= 1024.0 && unit < units.lastIndex) {
      value /= 1024.0
      unit++
    }
    val formatted = if (value >= 100.0) value.toInt().toString() else String.format(Locale.US, "%.1f", value)
    return "$formatted ${units[unit]}"
  }

  private fun contentIntent(job: DownloadJob, completed: Boolean): PendingIntent {
    val route = if (completed) "super-app://media-tools/downloads?tab=library" else "super-app://media-tools/downloads?tab=queue"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(route)).apply {
      setPackage(appContext.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getActivity(appContext, notificationId(job.id), intent, flags)
  }

  private fun actionIntent(action: String, jobId: String, titleRes: Int): NotificationCompat.Action {
    val intent = Intent(appContext, DownloadActionReceiver::class.java).apply {
      this.action = action
      putExtra(EXTRA_DOWNLOAD_ID, jobId)
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val requestCode = (action.hashCode() * 31 + jobId.hashCode())
    val pending = PendingIntent.getBroadcast(appContext, requestCode, intent, flags)
    return NotificationCompat.Action.Builder(0, text(titleRes), pending).build()
  }

  companion object {
    const val CHANNEL_PROGRESS = "media_download_progress"
    const val CHANNEL_RESULT = "media_download_results"
    const val EXTRA_DOWNLOAD_ID = "downloadId"
    const val ACTION_PAUSE = "expo.modules.mediadownloader.action.PAUSE"
    const val ACTION_RESUME = "expo.modules.mediadownloader.action.RESUME"
    const val ACTION_CANCEL = "expo.modules.mediadownloader.action.CANCEL"
    const val ACTION_RETRY = "expo.modules.mediadownloader.action.RETRY"
    private const val PROGRESS_ID_BASE = 92_000
  }
}
