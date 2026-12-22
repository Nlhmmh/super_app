import assert from "node:assert/strict";
import test from "node:test";

import type { MediaDownload } from "../services/media-tools/mediaDatabase.ts";
import {
  getDownloadDashboardSummary,
  getDownloadedMediaStats,
  isTransferringStatus,
  isWaitingStatus,
} from "../utils/media-tools/dashboardStats.ts";

const download = (patch: Partial<MediaDownload>): MediaDownload =>
  ({
    id: "d1",
    provider: "direct",
    formatId: null,
    sourceUrl: "https://example.com/video.mp4",
    downloadUrl: "https://example.com/video.mp4",
    filename: "video.mp4",
    mimeType: "video/mp4",
    mediaType: "video",
    expectedBytes: 1000,
    downloadedBytes: 640,
    status: "downloading",
    fileUri: null,
    resumeState: null,
    error: null,
    errorCode: null,
    etag: null,
    lastModified: null,
    retryCount: 0,
    nextRetryAt: null,
    resumeSupported: true,
    completedAt: null,
    canPause: true,
    canResume: true,
    canCancel: true,
    createdAt: 0,
    updatedAt: 0,
    lastPosition: 0,
    ...patch,
  }) as MediaDownload;

test("download summary is empty and honest without jobs", () => {
  const summary = getDownloadDashboardSummary([]);
  assert.equal(summary.current, null);
  assert.equal(summary.downloadingCount, 0);
  assert.equal(summary.queuedCount, 0);
  assert.equal(summary.progressRatio, null);
  assert.equal(summary.progressPercent, null);
  assert.equal(summary.speedBytesPerSecond, null);
});

test("download summary counts real statuses and reports current progress", () => {
  const summary = getDownloadDashboardSummary(
    [
      download({ id: "a", status: "queued", downloadedBytes: 0 }),
      download({ id: "b", status: "downloading", downloadedBytes: 640 }),
      download({ id: "c", status: "waiting_for_network" }),
      download({ id: "d", status: "paused" }),
      download({ id: "e", status: "failed" }),
    ],
    { b: 2_400_000, d: 99 },
  );
  assert.equal(summary.downloadingCount, 1);
  assert.equal(summary.queuedCount, 2);
  assert.equal(summary.pausedCount, 1);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.current?.id, "b");
  assert.equal(summary.progressRatio, 0.64);
  assert.equal(summary.progressPercent, 64);
  assert.equal(summary.speedBytesPerSecond, 2_400_000);
});

test("download summary never fabricates progress or speed", () => {
  const summary = getDownloadDashboardSummary(
    [download({ status: "downloading", expectedBytes: null })],
    { d1: Number.NaN },
  );
  assert.equal(summary.progressRatio, null);
  assert.equal(summary.progressPercent, null);
  assert.equal(summary.speedBytesPerSecond, null);
});

test("download summary falls back to the paused job when idle", () => {
  const summary = getDownloadDashboardSummary([
    download({ id: "p", status: "paused" }),
    download({ id: "f", status: "failed" }),
  ]);
  assert.equal(summary.current?.id, "p");
  assert.equal(summary.downloadingCount, 0);
});

test("downloaded media stats include only saved completed files", () => {
  const stats = getDownloadedMediaStats([
    download({
      id: "a",
      status: "completed",
      fileUri: "content://media/external/downloads/media/1",
      downloadedBytes: 2048,
    }),
    download({
      id: "b",
      status: "completed",
      fileUri: "content://media/external/downloads/media/2",
      downloadedBytes: 0,
      expectedBytes: 1024,
    }),
    download({ id: "c", status: "downloading", fileUri: null }),
    download({ id: "d", status: "completed", fileUri: null }),
  ]);
  assert.equal(stats.fileCount, 2);
  assert.equal(stats.totalBytes, 3072);
});

test("downloaded media stats withhold a partial total", () => {
  const stats = getDownloadedMediaStats([
    download({
      id: "a",
      status: "completed",
      fileUri: "content://media/external/downloads/media/1",
      downloadedBytes: 2048,
    }),
    download({
      id: "b",
      status: "completed",
      fileUri: "content://media/external/downloads/media/2",
      downloadedBytes: 0,
      expectedBytes: null,
    }),
  ]);
  assert.equal(stats.fileCount, 2);
  assert.equal(stats.totalBytes, null);
});

test("status grouping helpers match the manager statuses", () => {
  assert.equal(isTransferringStatus("downloading"), true);
  assert.equal(isTransferringStatus("finalizing"), true);
  assert.equal(isTransferringStatus("paused"), false);
  assert.equal(isWaitingStatus("queued"), true);
  assert.equal(isWaitingStatus("waiting_for_network"), true);
  assert.equal(isWaitingStatus("completed"), false);
});
