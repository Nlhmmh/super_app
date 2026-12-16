import {
getNextQueuedDownload,
recoverInterruptedDownload,
} from "../services/media-tools/downloadQueue.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
filenameFromUrl,
sanitizeMediaFilename,
} from "../utils/media-tools/filenameSanitizer.ts";
import {
isSupportedMediaMimeType,
normalizeMediaUrl,
} from "../utils/media-tools/urlValidator.ts";
import {
getRecommendedYoutubeFormat,
getYoutubeFormats,
} from "../utils/media-tools/youtubeFormats.ts";
import {
  formatRemainingDuration,
  getDownloadProgressRatio,
} from "../utils/media-tools/downloadProgress.ts";
import {
  canTransitionDownloadStatus,
  classifyDownloadError,
  getRecoveryDecision,
  getRetryDelayMs,
  mergeNativeJob,
  parseNativeDownloadJob,
  shouldAutoRetry,
} from "../utils/media-tools/downloadState.ts";
import { FEATURE_MAP } from "../features/featureRegistry.ts";

test("remaining durations are readable and omit zero-valued units", () => {
  assert.equal(formatRemainingDuration(0), "0s");
  assert.equal(formatRemainingDuration(-5), "0s");
  assert.equal(formatRemainingDuration(Number.NaN), "0s");
  assert.equal(formatRemainingDuration(45), "45s");
  assert.equal(formatRemainingDuration(59.9), "59s");
  assert.equal(formatRemainingDuration(60), "1m");
  assert.equal(formatRemainingDuration(75), "1m 15s");
  assert.equal(formatRemainingDuration(3600), "1h");
  assert.equal(formatRemainingDuration(3661), "1h 1m 1s");
  assert.equal(formatRemainingDuration(7325), "2h 2m 5s");
});

test("download progress ratios report known totals and clamp at completion", () => {
  assert.equal(getDownloadProgressRatio(0, 100), 0);
  assert.equal(getDownloadProgressRatio(25, 100), 0.25);
  assert.equal(getDownloadProgressRatio(150, 100), 1);
  assert.equal(getDownloadProgressRatio(25, null), null);
  assert.equal(getDownloadProgressRatio(25, 0), null);
});

test("Media Tools category and its routes are in global feature discovery", () => {
  assert.equal(FEATURE_MAP.get("media-tools")?.route, "/media-tools");
  assert.equal(
    FEATURE_MAP.get("media-tools-downloader")?.route,
    "/media-tools/downloader",
  );
  assert.equal(FEATURE_MAP.get("media-tools-player")?.favouriteEligible, true);
  assert.equal(FEATURE_MAP.has("media-tools-help"), false);
});

test("normalizes secure direct media links and permits scheme-less URLs", () => {
  assert.deepEqual(normalizeMediaUrl("example.com/media/video.mp4#preview"), {
    kind: "direct",
    url: "https://example.com/media/video.mp4",
  });
  assert.deepEqual(normalizeMediaUrl("https://cdn.example.com/audio.m4a"), {
    kind: "direct",
    url: "https://cdn.example.com/audio.m4a",
  });
});

test("normalizes supported YouTube video URLs and strips playlist/tracking data", () => {
  const videoId = "abcdefghijk";
  for (const url of [
    `https://www.youtube.com/watch?v=${videoId}`,
    `https://youtu.be/${videoId}`,
    `https://m.youtube.com/shorts/${videoId}`,
    `https://youtube.com/live/${videoId}`,
    `https://www.youtube.com/embed/${videoId}`,
    `https://youtube-nocookie.com/embed/${videoId}`,
  ]) {
    assert.deepEqual(normalizeMediaUrl(url), {
      kind: "youtube",
      url: `https://www.youtube.com/watch?v=${videoId}`,
    });
  }
  assert.deepEqual(
    normalizeMediaUrl(
      `https://youtube.com/watch?v=${videoId}&list=playlist&t=42`,
    ),
    {
      kind: "youtube",
      url: `https://www.youtube.com/watch?v=${videoId}`,
    },
  );
  assert.equal(
    normalizeMediaUrl("https://youtube.com/playlist?list=abc").kind,
    "invalid",
  );
  assert.equal(
    normalizeMediaUrl("https://youtube.com/shorts/abcdefghijk/extra").kind,
    "invalid",
  );
  assert.equal(
    normalizeMediaUrl("https://other.youtube.com/watch?v=abcdefghijk").kind,
    "direct",
  );
  assert.equal(
    normalizeMediaUrl("https://youtube.com.example.org/video.mp4").kind,
    "direct",
  );
});

test("YouTube quality choices include only available audio-only or video formats", () => {
  const formats = [
    {
      formatId: "video-720",
      ext: "mp4",
      height: 720,
      width: 1280,
      fps: 30,
      videoCodec: "avc1",
      audioCodec: "none",
      audioBitrate: null,
      sizeBytes: 1200,
      note: null,
    },
    {
      formatId: "video-360",
      ext: "webm",
      height: 360,
      width: 640,
      fps: 30,
      videoCodec: "vp9",
      audioCodec: "none",
      audioBitrate: null,
      sizeBytes: null,
      note: null,
    },
    {
      formatId: "audio-128",
      ext: "m4a",
      height: null,
      width: null,
      fps: null,
      videoCodec: "none",
      audioCodec: "mp4a",
      audioBitrate: 128,
      sizeBytes: 300,
      note: null,
    },
    {
      formatId: "combined",
      ext: "mp4",
      height: 360,
      width: 640,
      fps: 30,
      videoCodec: "avc1",
      audioCodec: "mp4a",
      audioBitrate: 128,
      sizeBytes: 1500,
      note: null,
    },
  ] as const;

  assert.deepEqual(
    getYoutubeFormats([...formats], "video").map((format) => format.formatId),
    ["video-720", "video-360", "combined"],
  );
  assert.deepEqual(
    getYoutubeFormats([...formats], "audio").map((format) => format.formatId),
    ["audio-128"],
  );
  assert.deepEqual(getYoutubeFormats([], "audio"), []);
  assert.equal(
    getRecommendedYoutubeFormat([...formats], "video")?.formatId,
    "video-720",
  );
  assert.equal(
    getRecommendedYoutubeFormat([...formats], "audio")?.formatId,
    "audio-128",
  );
});

test("rejects insecure, credential-bearing, and malformed URLs", () => {
  assert.deepEqual(normalizeMediaUrl("http://example.com/video.mp4"), {
    kind: "invalid",
    reason: "scheme",
  });
  assert.deepEqual(
    normalizeMediaUrl("https://user:pass@example.com/video.mp4"),
    {
      kind: "invalid",
      reason: "url",
    },
  );
  assert.equal(
    normalizeMediaUrl("https://user@youtube.com/watch?v=abc").kind,
    "invalid",
  );
  assert.equal(normalizeMediaUrl("javascript:alert(1)").kind, "invalid");
  assert.equal(normalizeMediaUrl("not a url").kind, "invalid");
});

test("accepts media MIME types but rejects web pages and streaming playlists", () => {
  assert.equal(isSupportedMediaMimeType("video/mp4; charset=binary"), true);
  assert.equal(isSupportedMediaMimeType("audio/ogg"), true);
  assert.equal(isSupportedMediaMimeType("application/ogg"), false);
  assert.equal(isSupportedMediaMimeType("text/html"), false);
  assert.equal(
    isSupportedMediaMimeType("application/vnd.apple.mpegurl"),
    false,
  );
});

test("sanitizes path separators and traversal from file names", () => {
  assert.equal(
    sanitizeMediaFilename("../folder/video?.mp4"),
    "_folder_video_.mp4",
  );
  assert.equal(sanitizeMediaFilename("   "), "media");
  assert.equal(
    filenameFromUrl("https://example.com/downloads/My%20video.mp4"),
    "My video.mp4",
  );
});

test("the queue starts the oldest queued item and skips paused or failed work", () => {
  const paused = { status: "paused", createdAt: 0 };
  const failed = { status: "failed", createdAt: 1 };
  const first = { status: "queued", createdAt: 2 };
  const next = { status: "queued", createdAt: 3 };
  assert.equal(getNextQueuedDownload([next, paused, failed, first]), first);
  assert.equal(getNextQueuedDownload([paused, failed]), undefined);
});

test("restart preserves resumable partials and discards incomplete downloads without resume state", () => {
  const resumeState = { offset: 2048 };
  const resumable = {
    status: "downloading",
    resumeState,
    error: null,
    downloadedBytes: 2048,
  };
  assert.deepEqual(recoverInterruptedDownload(resumable), {
    item: { ...resumable, status: "paused" },
    discardPartial: false,
  });
  const interrupted = recoverInterruptedDownload({
    ...resumable,
    resumeState: null,
  });
  assert.equal(interrupted?.item.status, "failed");
  assert.equal(interrupted?.discardPartial, true);
  assert.equal(
    recoverInterruptedDownload({ ...resumable, status: "completed" }),
    null,
  );
});

test("the native state machine rejects restarting terminal jobs and allows recovery paths", () => {
  assert.equal(canTransitionDownloadStatus("paused", "queued"), true);
  assert.equal(canTransitionDownloadStatus("downloading", "paused"), true);
  assert.equal(canTransitionDownloadStatus("waiting_for_network", "queued"), true);
  assert.equal(canTransitionDownloadStatus("interrupted", "recovering"), true);
  assert.equal(canTransitionDownloadStatus("recovering", "queued"), true);
  assert.equal(canTransitionDownloadStatus("processing", "finalizing"), true);
  assert.equal(canTransitionDownloadStatus("finalizing", "completed"), true);
  assert.equal(canTransitionDownloadStatus("failed", "queued"), true);
  // Completed never restarts; cancelled may only re-queue via manual Retry
  // (recovery and automatic retry never touch cancelled jobs).
  assert.equal(canTransitionDownloadStatus("completed", "queued"), false);
  assert.equal(canTransitionDownloadStatus("cancelled", "queued"), true);
  assert.equal(canTransitionDownloadStatus("cancelled", "downloading"), false);
  assert.equal(canTransitionDownloadStatus("completed", "downloading"), false);
  // Processing is not downloading.
  assert.equal(canTransitionDownloadStatus("processing", "downloading"), false);
});

test("retry classification is bounded and permanent failures never retry", () => {
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_NETWORK").retryable, true);
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_RATE_LIMITED").retryable, true);
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_EXPIRED").retryable, true);
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_INVALID").retryable, false);
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_STORAGE").retryable, false);
  assert.equal(classifyDownloadError("ERR_DOWNLOAD_UNSUPPORTED_FORMAT").retryable, false);
  assert.equal(classifyDownloadError(null).retryable, false);
  assert.equal(shouldAutoRetry("ERR_DOWNLOAD_NETWORK", 0, 3, true), true);
  assert.equal(shouldAutoRetry("ERR_DOWNLOAD_NETWORK", 3, 3, true), false);
  assert.equal(shouldAutoRetry("ERR_DOWNLOAD_NETWORK", 0, 3, false), false);
  assert.equal(shouldAutoRetry("ERR_DOWNLOAD_INVALID", 0, 3, true), false);
});

test("retry backoff grows exponentially, respects Retry-After, and is capped", () => {
  assert.equal(getRetryDelayMs(1), 2_000);
  assert.equal(getRetryDelayMs(2), 4_000);
  assert.equal(getRetryDelayMs(3), 8_000);
  assert.equal(getRetryDelayMs(20), 60_000);
  assert.equal(getRetryDelayMs(1, 5_000), 5_000);
  assert.equal(getRetryDelayMs(1, 999_999), 60_000);
});

test("recovery keeps paused and terminal jobs untouched and waits for eligible networks", () => {
  const wifi = { wifiOnly: true, onWifi: false, hasNetwork: true };
  assert.equal(getRecoveryDecision("paused", wifi), "keep");
  assert.equal(getRecoveryDecision("cancelled", wifi), "keep");
  assert.equal(getRecoveryDecision("completed", wifi), "keep");
  assert.equal(getRecoveryDecision("failed", wifi), "keep");
  assert.equal(getRecoveryDecision("downloading", wifi), "wait-for-network");
  assert.equal(
    getRecoveryDecision("downloading", { wifiOnly: false, onWifi: false, hasNetwork: false }),
    "wait-for-network",
  );
  assert.equal(
    getRecoveryDecision("interrupted", { wifiOnly: false, onWifi: false, hasNetwork: true }),
    "queue",
  );
  assert.equal(
    getRecoveryDecision("queued", { wifiOnly: true, onWifi: true, hasNetwork: true }),
    "queue",
  );
});

test("native payload validation rejects malformed jobs and preserves unknown sizes", () => {
  assert.equal(parseNativeDownloadJob(null), null);
  assert.equal(parseNativeDownloadJob("job"), null);
  assert.equal(parseNativeDownloadJob({ id: "x" }), null);
  assert.equal(
    parseNativeDownloadJob({ id: "x", status: "bogus", provider: "direct" }),
    null,
  );
  const job = parseNativeDownloadJob({
    id: "job-1",
    provider: "direct",
    sourceUrl: "https://example.com/a.mp4",
    downloadUrl: "https://example.com/a.mp4",
    filename: "a.mp4",
    mimeType: "video/mp4",
    mediaType: "video",
    expectedBytes: null,
    downloadedBytes: 10,
    status: "downloading",
    progress: null,
    speedBytesPerSecond: 2048,
    etaSeconds: null,
    canPause: true,
    canResume: false,
    canCancel: true,
  });
  assert.ok(job);
  assert.equal(job.expectedBytes, null);
  assert.equal(job.progress, null);
  assert.equal(job.speedBytesPerSecond, 2048);
  // Out-of-range progress is clamped, negative sizes are rejected as unknown.
  const clamped = parseNativeDownloadJob({
    id: "job-2",
    provider: "direct",
    status: "downloading",
    expectedBytes: -5,
    downloadedBytes: -1,
    progress: 7,
  });
  assert.ok(clamped);
  assert.equal(clamped.expectedBytes, null);
  assert.equal(clamped.downloadedBytes, 0);
  assert.equal(clamped.progress, 1);
});

test("stale native snapshots do not revert a newer local rename or playback position", () => {
  const existing = {
    id: "job-1",
    provider: "direct" as const,
    formatId: null,
    sourceUrl: "https://example.com/a.mp4",
    downloadUrl: "https://example.com/a.mp4",
    filename: "Renamed.mp4",
    mimeType: "video/mp4",
    mediaType: "video" as const,
    expectedBytes: 100,
    downloadedBytes: 100,
    status: "completed" as const,
    fileUri: "content://downloads/renamed",
    resumeState: null,
    error: null,
    errorCode: null,
    etag: null,
    lastModified: null,
    retryCount: 0,
    nextRetryAt: null,
    resumeSupported: true,
    completedAt: 1000,
    canPause: false,
    canResume: false,
    canCancel: false,
    createdAt: 500,
    updatedAt: 5000,
    lastPosition: 42,
  };
  const native = parseNativeDownloadJob({
    id: "job-1",
    provider: "direct",
    filename: "a.mp4",
    mimeType: "video/mp4",
    mediaType: "video",
    status: "completed",
    fileUri: "content://downloads/original",
    downloadedBytes: 100,
    expectedBytes: 100,
    createdAt: 500,
    updatedAt: 2000,
    completedAt: 1000,
  });
  assert.ok(native);
  const merged = mergeNativeJob(existing, native);
  assert.equal(merged.filename, "Renamed.mp4");
  assert.equal(merged.fileUri, "content://downloads/renamed");
  assert.equal(merged.lastPosition, 42);
});
