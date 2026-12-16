package expo.modules.mediadownloader.download

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/**
 * Durable recovery via WorkManager: runs after process death, reboot (via
 * [DownloadBootReceiver]), network restoration, and scheduled retry checkpoints.
 * It never runs the transfer itself; it reconciles persisted jobs and hands
 * eligible work back to the native manager/foreground service.
 */
class DownloadRecoveryWorker(
  appContext: Context,
  params: WorkerParameters,
) : Worker(appContext, params) {

  override fun doWork(): Result {
    val manager = NativeDownloadManager.get(applicationContext)
    manager.reconcile()
    return if (manager.hasRunningJob()) Result.success() else Result.success()
  }

  companion object {
    private const val UNIQUE_WORK = "media-download-recovery"
    private const val UNIQUE_DELAYED_WORK = "media-download-retry"

    fun enqueue(context: Context) {
      val request = OneTimeWorkRequestBuilder<DownloadRecoveryWorker>()
        .setConstraints(
          Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(),
        )
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .build()
      WorkManager.getInstance(context.applicationContext)
        .enqueueUniqueWork(UNIQUE_WORK, ExistingWorkPolicy.KEEP, request)
    }

    fun enqueueDelayed(context: Context, delayMs: Long) {
      val request = OneTimeWorkRequestBuilder<DownloadRecoveryWorker>()
        .setConstraints(
          Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(),
        )
        .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
        .build()
      WorkManager.getInstance(context.applicationContext)
        .enqueueUniqueWork(UNIQUE_DELAYED_WORK, ExistingWorkPolicy.REPLACE, request)
    }
  }
}

/** Restores eligible persisted jobs after device reboot when execution is allowed. */
class DownloadBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action == Intent.ACTION_BOOT_COMPLETED) {
      try {
        DownloadRecoveryWorker.enqueue(context.applicationContext)
      } catch (error: Exception) {
        Log.w("DownloadBootReceiver", "Could not schedule boot recovery", error)
      }
    }
  }
}
