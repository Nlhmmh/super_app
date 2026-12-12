import { File,type Directory } from "expo-file-system";
import {
downloadYoutubeVideo,
type YoutubeDownloadProgress,
} from "@/modules/media-downloader/src";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { finalizeMediaFile } from "@/services/media-tools/mediaStorage";
import { sanitizeMediaFilename } from "@/utils/media-tools/filenameSanitizer";
import {
PROGRESS_INTERVAL_MS,
type DownloadLifecycle,
} from "./downloadLifecycle";

function getMimeType(filename: string, mediaType: "video" | "audio"): string {
  const extension = filename.split(".").pop()?.toLowerCase();
  const audioMimeTypes: Record<string, string> = {
    aac: "audio/aac",
    flac: "audio/flac",
    m4a: "audio/mp4",
    mp3: "audio/mpeg",
    opus: "audio/opus",
    wav: "audio/wav",
    webm: "audio/webm",
  };
  const videoMimeTypes: Record<string, string> = {
    mkv: "video/x-matroska",
    mp4: "video/mp4",
    webm: "video/webm",
  };
  return mediaType === "audio"
    ? (audioMimeTypes[extension ?? ""] ?? "audio/octet-stream")
    : (videoMimeTypes[extension ?? ""] ?? "video/octet-stream");
}

export async function runYoutubeDownload(
  item: MediaDownload,
  directory: Directory,
  lifecycle: DownloadLifecycle,
): Promise<void> {
  let nativeFile: File | null = null;
  try {
    if (!item.formatId) {
      throw new Error(
        "The selected YouTube format is missing. Analyze the video again.",
      );
    }
    await lifecycle.update({
      status: "downloading",
      downloadedBytes: 0,
      expectedBytes: null,
    });
    let lastProgressUpdate = 0;
    let previousProgress: { at: number; bytes: number } | null = null;
    const result = await downloadYoutubeVideo(
      item.downloadUrl,
      item.formatId,
      item.id,
      (progress: YoutubeDownloadProgress) => {
        if (!lifecycle.isDownloading()) return;
        const now = Date.now();
        if (now - lastProgressUpdate < PROGRESS_INTERVAL_MS) return;
        lastProgressUpdate = now;
        if (previousProgress && now > previousProgress.at) {
          const rate = Math.max(
            0,
            ((progress.downloadedBytes - previousProgress.bytes) * 1000) /
              (now - previousProgress.at),
          );
          lifecycle.setSpeed(rate);
        }
        previousProgress = {
          at: now,
          bytes: progress.downloadedBytes,
        };
        void lifecycle
          .update({
            status: "downloading",
            downloadedBytes: progress.downloadedBytes,
            expectedBytes: progress.expectedBytes,
          })
          .catch((error: unknown) => {
            console.error("Could not save YouTube download progress:", error);
          });
      },
    );
    nativeFile = new File(result.fileUri);
    if (
      !nativeFile.exists ||
      nativeFile.size <= 0 ||
      nativeFile.size !== result.sizeBytes
    ) {
      throw new Error(
        "The native downloader returned an incomplete media file.",
      );
    }
    await lifecycle.update({ status: "processing" });
    const originalExtension =
      result.filename.split(".").pop()?.toLowerCase() ?? "";
    const extension = /^[a-z0-9]{2,5}$/.test(originalExtension)
      ? originalExtension
      : item.mediaType === "audio"
        ? "m4a"
        : "mkv";
    const nameWithoutExtension = sanitizeMediaFilename(
      item.filename.replace(/\.[a-z0-9]{2,5}$/i, ""),
    );
    const filename = `${nameWithoutExtension}.${extension}`;
    const mimeType = getMimeType(filename, item.mediaType);
    const storedFile = await finalizeMediaFile({
      source: nativeFile,
      directory,
      filename,
      mimeType,
      expectedSize: result.sizeBytes,
      errorMessage:
        "The downloaded media could not be verified in device storage.",
    });
    await lifecycle.update({
      filename: storedFile.filename,
      mimeType,
      status: "completed",
      downloadedBytes: storedFile.sizeBytes,
      expectedBytes: storedFile.sizeBytes,
      fileUri: storedFile.fileUri,
      error: null,
    });
  } catch (error) {
    if (nativeFile?.exists) nativeFile.delete();
    throw error;
  }
}
