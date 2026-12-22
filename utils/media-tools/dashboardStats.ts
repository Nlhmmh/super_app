// Pure derivations for the Media Tools dashboard. No React Native imports
// so they can be unit-tested in Node.
import type { MediaDownload } from "../../services/media-tools/mediaDatabase.ts";
import { getDownloadProgressRatio } from "./downloadProgress.ts";

const TRANSFER_STATUSES = [
  "downloading",
  "preparing",
  "recovering",
  "processing",
  "finalizing",
] as const;
const WAITING_STATUSES = ["queued", "waiting_for_network"] as const;

export const isTransferringStatus = (status: string): boolean =>
  (TRANSFER_STATUSES as readonly string[]).includes(status);

export const isWaitingStatus = (status: string): boolean =>
  (WAITING_STATUSES as readonly string[]).includes(status);

export type DownloadDashboardSummary = {
  downloadingCount: number;
  queuedCount: number;
  pausedCount: number;
  failedCount: number;
  /** The download the card describes: transferring first, then paused/queued. */
  current: MediaDownload | null;
  progressRatio: number | null;
  progressPercent: number | null;
  speedBytesPerSecond: number | null;
};

/**
 * Snapshot of the download queue for the dashboard. Counts come from the
 * existing job statuses; progress and speed are only reported when the
 * underlying data is actually available (never fabricated).
 */
export const getDownloadDashboardSummary = (
  downloads: readonly MediaDownload[],
  speeds: Record<string, number> = {},
): DownloadDashboardSummary => {
  const downloadingCount = downloads.filter(
    (item) => item.status === "downloading",
  ).length;
  const queuedCount = downloads.filter((item) =>
    isWaitingStatus(item.status),
  ).length;
  const pausedCount = downloads.filter(
    (item) => item.status === "paused",
  ).length;
  const failedCount = downloads.filter(
    (item) => item.status === "failed",
  ).length;

  const current =
    downloads.find((item) => item.status === "downloading") ??
    downloads.find((item) => isTransferringStatus(item.status)) ??
    downloads.find((item) => item.status === "paused") ??
    downloads.find((item) => isWaitingStatus(item.status)) ??
    null;

  const progressRatio = current
    ? getDownloadProgressRatio(current.downloadedBytes, current.expectedBytes)
    : null;
  const rawSpeed = current ? speeds[current.id] : undefined;
  const speedBytesPerSecond =
    typeof rawSpeed === "number" && Number.isFinite(rawSpeed) && rawSpeed > 0
      ? rawSpeed
      : null;

  return {
    downloadingCount,
    queuedCount,
    pausedCount,
    failedCount,
    current,
    progressRatio,
    progressPercent:
      progressRatio === null ? null : Math.round(progressRatio * 100),
    speedBytesPerSecond,
  };
};

export type DownloadedMediaStats = {
  fileCount: number;
  /** Sum of known sizes; null when any completed file's size is unknown. */
  totalBytes: number | null;
};

/**
 * Statistics for saved media: only completed downloads that have a published
 * file count. A partial total is never presented as the exact storage usage.
 */
export const getDownloadedMediaStats = (
  downloads: readonly MediaDownload[],
): DownloadedMediaStats => {
  const completed = downloads.filter(
    (item) => item.status === "completed" && item.fileUri,
  );
  const sizes = completed.map((item) =>
    item.downloadedBytes > 0
      ? item.downloadedBytes
      : typeof item.expectedBytes === "number" && item.expectedBytes > 0
        ? item.expectedBytes
        : null,
  );
  const totalBytes = sizes.every((size): size is number => size !== null)
    ? sizes.reduce((sum, size) => sum + size, 0)
    : null;
  return { fileCount: completed.length, totalBytes };
};
