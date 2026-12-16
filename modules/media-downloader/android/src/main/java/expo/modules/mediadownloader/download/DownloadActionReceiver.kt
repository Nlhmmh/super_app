package expo.modules.mediadownloader.download

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Handles native notification actions (pause/resume/cancel/retry) without the
 * JavaScript runtime. Declared non-exported in the manifest; only this app's
 * PendingIntents can invoke it. Stale actions on terminal jobs are no-ops in
 * the manager.
 */
class DownloadActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val jobId = intent?.getStringExtra(DownloadNotificationManager.EXTRA_DOWNLOAD_ID)
      ?: return
    val manager = NativeDownloadManager.get(context)
    try {
      when (intent.action) {
        DownloadNotificationManager.ACTION_PAUSE -> manager.pause(jobId)
        DownloadNotificationManager.ACTION_RESUME -> manager.resume(jobId)
        DownloadNotificationManager.ACTION_CANCEL -> manager.cancel(jobId)
        DownloadNotificationManager.ACTION_RETRY -> manager.retry(jobId)
      }
    } catch (error: Exception) {
      Log.w(TAG, "Download notification action failed", error)
    }
  }

  private companion object {
    const val TAG = "DownloadActionReceiver"
  }
}
