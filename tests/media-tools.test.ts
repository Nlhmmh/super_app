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
import { getDownloadProgressRatio } from "../utils/media-tools/downloadProgress.ts";
import { FEATURE_MAP } from "../features/featureRegistry.ts";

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
