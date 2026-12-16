package expo.modules.mediadownloader.download

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log

/**
 * Foreground service that keeps download execution eligible while the app is
 * backgrounded or the screen is locked. It owns no transfer logic itself; the
 * [NativeDownloadManager] runs the single-threaded queue and stops this service
 * when no eligible work remains.
 */
class DownloadForegroundService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val manager = NativeDownloadManager.get(this)
    val notifications = DownloadNotificationManager(applicationContext)
    val job = manager.activeJobSnapshot()
      ?: manager.list().firstOrNull { it.status == DownloadStatus.DOWNLOADING || it.status == DownloadStatus.QUEUED }
    if (job == null) {
      // No transfer to show: never post a placeholder notification. The manager
      // only starts this service when eligible work exists, so this is just a
      // race guard (e.g. the job was cancelled in between). Exit promptly,
      // well within the startForeground deadline.
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      val notification = notifications.buildProgressNotification(job, null)
      val notificationId = notifications.progressNotificationId(job.id)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(
          notificationId,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
        )
      } else {
        startForeground(notificationId, notification)
      }
    } catch (error: Exception) {
      Log.w(TAG, "Could not start foreground notification", error)
    }
    manager.reconcile()
    return START_STICKY
  }

  override fun onDestroy() {
    NativeDownloadManager.get(this).onServiceStopped()
    super.onDestroy()
  }

  companion object {
    private const val TAG = "DownloadService"
  }
}
