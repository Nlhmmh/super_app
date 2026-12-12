import type { Directory,DownloadTask,File } from "expo-file-system";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { finalizeMediaFile } from "@/services/media-tools/mediaStorage";
import {
createDirectDownloadTask,
restoreDirectDownloadTask,
} from "./DirectDownloadProvider";
import {
APP_BACKGROUNDED_MESSAGE,
PROGRESS_INTERVAL_MS,
type DownloadLifecycle,
} from "./downloadLifecycle";

type DirectDownloadLifecycle = DownloadLifecycle & {
  registerTask: (task: DownloadTask) => void;
  isAppActive: () => boolean;
};

export async function runDirectDownload(
  item: MediaDownload,
  directory: Directory,
  temporaryFile: File,
  lifecycle: DirectDownloadLifecycle,
): Promise<void> {
  let lastProgressUpdate = 0;
  let responseTotalBytes = item.expectedBytes;
  let previousProgress: { at: number; bytes: number } | null = null;
  const onProgress = (progress: {
    bytesWritten: number;
    totalBytes: number;
  }) => {
    if (!lifecycle.isDownloading()) return;
    const now = Date.now();
    if (
      now - lastProgressUpdate < PROGRESS_INTERVAL_MS &&
      progress.totalBytes !== progress.bytesWritten
    )
      return;
    lastProgressUpdate = now;
    if (progress.totalBytes > 0) responseTotalBytes = progress.totalBytes;
    if (previousProgress && now > previousProgress.at) {
      const rate = Math.max(
        0,
        ((progress.bytesWritten - previousProgress.bytes) * 1000) /
          (now - previousProgress.at),
      );
      lifecycle.setSpeed(rate);
    }
    previousProgress = { at: now, bytes: progress.bytesWritten };
    void lifecycle
      .update({
        status: "downloading",
        downloadedBytes: progress.bytesWritten,
        expectedBytes:
          progress.totalBytes > 0 ? progress.totalBytes : item.expectedBytes,
      })
      .catch((error: unknown) => {
        console.error("Could not save media download progress:", error);
      });
  };

  const task = item.resumeState
    ? restoreDirectDownloadTask(item.resumeState, onProgress)
    : createDirectDownloadTask(item.downloadUrl, temporaryFile, onProgress);
  lifecycle.registerTask(task);
  if (!lifecycle.isAppActive()) {
    await lifecycle.update({
      status: "paused",
      error: APP_BACKGROUNDED_MESSAGE,
    });
    return;
  }
  await lifecycle.update({ status: "downloading", error: null });
  if (!lifecycle.canContinue()) return;
  const downloadedFile = item.resumeState
    ? await task.resumeAsync()
    : await task.downloadAsync();

  if (!downloadedFile || !lifecycle.canContinue()) return;
  await lifecycle.update({ status: "processing" });
  if (!downloadedFile.exists || downloadedFile.size <= 0) {
    throw new Error("The server returned an empty or incomplete file.");
  }
  if (
    responseTotalBytes !== null &&
    downloadedFile.size !== responseTotalBytes
  ) {
    throw new Error(
      "The downloaded file size did not match the server response.",
    );
  }

  const storedFile = await finalizeMediaFile({
    source: downloadedFile,
    directory,
    filename: item.filename,
    mimeType: item.mimeType,
    expectedSize: downloadedFile.size,
    errorMessage: "The completed file could not be verified in storage.",
  });
  await lifecycle.update({
    filename: storedFile.filename,
    status: "completed",
    downloadedBytes: storedFile.sizeBytes,
    expectedBytes: storedFile.sizeBytes,
    fileUri: storedFile.fileUri,
    resumeState: null,
    error: null,
  });
}
