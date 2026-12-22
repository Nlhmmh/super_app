import assert from "node:assert/strict";
import test from "node:test";

import type { MediaDownload } from "../services/media-tools/mediaDatabase.ts";
import { parseLibraryFilterParam } from "../utils/media-tools/downloadsView.ts";
import {
  clampSeek,
  createSleepTimer,
  DEFAULT_VIDEO_PREFERENCES,
  formatPlaybackTime,
  formatRemainingTime,
  getAspectModeFromPinch,
  getCompletionAction,
  getInlineVideoHeight,
  getPlaybackRatio,
  getResolutionLabel,
  getResumePosition,
  getSeekBurstTarget,
  getSleepMinutesLeft,
  getSleepTimerOption,
  getSwipeSeekTarget,
  getVerticalAdjustLevel,
  getVerticalGestureKind,
  getVideoAspectRatio,
  getVideoDisplayTitle,
  getVideoQueue,
  nextSeekBurst,
  parsePlaybackRate,
  parseVideoPreferences,
  PLAYBACK_RATES,
  SEEK_BURST_WINDOW_MS,
} from "../utils/media-tools/videoPlayback.ts";

const video = (patch: Partial<MediaDownload>): MediaDownload => ({
  id: "v1",
  provider: "direct",
  formatId: null,
  sourceUrl: "https://example.com/video.mp4",
  downloadUrl: "https://example.com/video.mp4",
  filename: "video.mp4",
  mimeType: "video/mp4",
  mediaType: "video",
  expectedBytes: 1000,
  downloadedBytes: 1000,
  status: "completed",
  fileUri: "content://media/external/downloads/1",
  resumeState: null,
  error: null,
  errorCode: null,
  etag: null,
  lastModified: null,
  retryCount: 0,
  nextRetryAt: null,
  resumeSupported: true,
  completedAt: 1_000,
  canPause: false,
  canResume: false,
  canCancel: false,
  createdAt: 0,
  updatedAt: 0,
  lastPosition: 0,
  historyHidden: false,
  ...patch,
});

test("resume skips short, missing and near-end positions", () => {
  assert.equal(getResumePosition(0, 120), 0);
  assert.equal(getResumePosition(2.5, 120), 0);
  assert.equal(getResumePosition(null, 120), 0);
  assert.equal(getResumePosition(Number.NaN, 120), 0);
  assert.equal(getResumePosition(60, 120), 60);
  assert.equal(getResumePosition(116, 120), 0);
  assert.equal(getResumePosition(130, 120), 0);
});

test("resume keeps a plausible position when duration is unknown", () => {
  assert.equal(getResumePosition(42, 0), 42);
  assert.equal(getResumePosition(42, null), 42);
});

test("seek targets stay inside the video", () => {
  assert.equal(clampSeek(-5, 100), 0);
  assert.equal(clampSeek(150, 100), 100);
  assert.equal(clampSeek(40, 100), 40);
  assert.equal(clampSeek(500, null), 500);
  assert.equal(clampSeek(Number.NaN, 100), 0);
});

test("progress ratio is bounded and zero without a duration", () => {
  assert.equal(getPlaybackRatio(50, 100), 0.5);
  assert.equal(getPlaybackRatio(150, 100), 1);
  assert.equal(getPlaybackRatio(10, 0), 0);
});

test("aspect ratio is derived from the track and clamped", () => {
  assert.equal(getVideoAspectRatio(null), 16 / 9);
  assert.equal(getVideoAspectRatio({ width: 1920, height: 1080 }), 1920 / 1080);
  assert.equal(getVideoAspectRatio({ width: 1080, height: 1920 }), 9 / 16);
  assert.equal(getVideoAspectRatio({ width: 400, height: 2000 }), 9 / 16);
  assert.equal(getVideoAspectRatio({ width: 0, height: 0 }), 16 / 9);
});

test("inline height fills width but is capped for tall videos", () => {
  assert.equal(getInlineVideoHeight(360, 16 / 9, 800), 202.5);
  assert.equal(getInlineVideoHeight(360, 9 / 16, 800), 480);
});

test("resolution label and time formatting", () => {
  assert.equal(getResolutionLabel({ width: 1920, height: 1080 }), "1080p");
  assert.equal(getResolutionLabel({ width: 720, height: 1280 }), "720p");
  assert.equal(getResolutionLabel(null), null);
  assert.equal(formatPlaybackTime(0), "0:00");
  assert.equal(formatPlaybackTime(65.9), "1:05");
  assert.equal(formatPlaybackTime(3725), "1:02:05");
  assert.equal(formatPlaybackTime(-3), "0:00");
});

test("stored playback speed is validated", () => {
  assert.equal(parsePlaybackRate("1.5"), 1.5);
  assert.equal(parsePlaybackRate("3"), 1);
  assert.equal(parsePlaybackRate(null), 1);
  assert.equal(parsePlaybackRate("abc"), 1);
});

test("display title hides the extension and normalizes separators", () => {
  assert.equal(getVideoDisplayTitle("My_Holiday__Clip.mkv"), "My Holiday Clip");
  assert.equal(getVideoDisplayTitle("  spaced   out  name.MP4 "), "spaced out name");
  assert.equal(getVideoDisplayTitle("no-extension"), "no-extension");
  assert.equal(getVideoDisplayTitle("v1.2 final.webm"), "v1.2 final");
  assert.equal(getVideoDisplayTitle(".hidden"), ".hidden");
  assert.equal(getVideoDisplayTitle("___.mp4"), "___.mp4");
});

test("speed options cover 0.25× to 2× in 0.25 steps", () => {
  assert.deepEqual([...PLAYBACK_RATES], [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  assert.equal(parsePlaybackRate("0.25"), 0.25);
  assert.equal(parsePlaybackRate("1.75"), 1.75);
});

test("remaining time counts down and never goes negative", () => {
  assert.equal(formatRemainingTime(30, 238), "−3:28");
  assert.equal(formatRemainingTime(300, 238), "−0:00");
  assert.equal(formatRemainingTime(Number.NaN, 60), "−1:00");
});

test("double-tap bursts accumulate in one direction within the window", () => {
  const first = nextSeekBurst(null, 1, 40, 0);
  assert.deepEqual(first, { direction: 1, startSeconds: 40, steps: 1, lastTapAt: 0 });
  assert.equal(getSeekBurstTarget(first, 100), 50);
  const second = nextSeekBurst(first, 1, 50, 300);
  assert.equal(second.steps, 2);
  assert.equal(getSeekBurstTarget(second, 100), 60);
  // Direction change or a pause restarts from the current position.
  assert.equal(nextSeekBurst(second, -1, 60, 400).steps, 1);
  assert.equal(nextSeekBurst(second, 1, 60, 300 + SEEK_BURST_WINDOW_MS + 1).startSeconds, 60);
  // Bounded by the video.
  assert.equal(getSeekBurstTarget(nextSeekBurst(null, -1, 4, 0), 100), 0);
  assert.equal(getSeekBurstTarget({ direction: 1, startSeconds: 95, steps: 3, lastTapAt: 0 }, 100), 100);
});

test("horizontal swipe seek scales with width and stays in bounds", () => {
  assert.equal(getSwipeSeekTarget(100, 400, 800, 3600), 145);
  assert.equal(getSwipeSeekTarget(10, -800, 800, 3600), 0);
  // Short videos: a full-width swipe spans the whole video.
  assert.equal(getSwipeSeekTarget(0, 800, 800, 30), 30);
  assert.equal(getSwipeSeekTarget(20, 50, 0, 100), 20);
});

test("vertical gestures pick a side and clamp the level", () => {
  assert.equal(getVerticalGestureKind(100, 800), "brightness");
  assert.equal(getVerticalGestureKind(500, 800), "volume");
  assert.equal(getVerticalAdjustLevel(0.5, -200, 400), 1);
  assert.equal(getVerticalAdjustLevel(0.5, 100, 400), 0.25);
  assert.equal(getVerticalAdjustLevel(0.2, 400, 400), 0);
  assert.equal(getVerticalAdjustLevel(0.4, 10, 0), 0.4);
});

test("pinch switches between fit and fill only past thresholds", () => {
  assert.equal(getAspectModeFromPinch("fit", 1.3), "fill");
  assert.equal(getAspectModeFromPinch("fill", 0.8), "fit");
  assert.equal(getAspectModeFromPinch("fit", 1.05), "fit");
  assert.equal(getAspectModeFromPinch("fill", Number.NaN), "fill");
});

test("completion: sleep-at-end, then repeat, then optional auto-next", () => {
  const base = { sleepAtEnd: false, repeat: false, autoNext: false, hasNext: true };
  assert.equal(getCompletionAction(base), "overlay");
  assert.equal(getCompletionAction({ ...base, autoNext: true }), "next");
  assert.equal(getCompletionAction({ ...base, autoNext: true, hasNext: false }), "overlay");
  assert.equal(getCompletionAction({ ...base, autoNext: true, repeat: true }), "repeat");
  assert.equal(getCompletionAction({ ...base, repeat: true, sleepAtEnd: true }), "sleep");
});

test("more videos exclude the current one and skip unplayable items", () => {
  const downloads = [
    video({ id: "a", completedAt: 3 }),
    video({ id: "b", completedAt: 2 }),
    video({ id: "c", completedAt: 1 }),
    video({ id: "audio", mediaType: "audio", completedAt: 4 }),
    video({ id: "missing", fileUri: null, completedAt: 5 }),
    video({ id: "queued", status: "downloading", completedAt: null }),
  ];
  const middle = getVideoQueue(downloads, "b");
  assert.deepEqual(middle.others.map((item) => item.id), ["a", "c"]);
  assert.equal(middle.next?.id, "c");
  assert.equal(getVideoQueue(downloads, "c").next, null);
  assert.deepEqual(getVideoQueue([video({ id: "a" })], "a").others, []);
});

test("sleep timer options round-trip and count down", () => {
  const timer = createSleepTimer(30, 1_000);
  assert.deepEqual(timer, { kind: "minutes", minutes: 30, deadlineMs: 1_801_000 });
  assert.equal(getSleepTimerOption(timer), 30);
  assert.equal(getSleepMinutesLeft(timer, 1_000 + 29 * 60_000 + 1), 1);
  assert.equal(getSleepMinutesLeft(timer, 2_000_000), 0);
  assert.equal(getSleepTimerOption(createSleepTimer("end", 0)), "end");
  assert.equal(getSleepMinutesLeft(createSleepTimer("off", 0), 0), null);
});

test("video preferences validate each field and migrate the old speed", () => {
  assert.deepEqual(parseVideoPreferences(null), DEFAULT_VIDEO_PREFERENCES);
  assert.deepEqual(parseVideoPreferences("not json"), DEFAULT_VIDEO_PREFERENCES);
  assert.equal(DEFAULT_VIDEO_PREFERENCES.autoNext, false);
  assert.equal(DEFAULT_VIDEO_PREFERENCES.gestures, true);
  assert.equal(parseVideoPreferences(null, "1.5").rate, 1.5);
  const parsed = parseVideoPreferences(
    JSON.stringify({ rate: 3, aspect: "zoom", repeat: true, gestures: "no", autoNext: true }),
    "0.5",
  );
  assert.deepEqual(parsed, {
    ...DEFAULT_VIDEO_PREFERENCES,
    rate: 1,
    repeat: true,
    autoNext: true,
  });
  assert.equal(parseVideoPreferences(JSON.stringify({ rate: 0.75, aspect: "fill" })).aspect, "fill");
});

test("library filter route parameter is validated", () => {
  assert.equal(parseLibraryFilterParam("video"), "video");
  assert.equal(parseLibraryFilterParam(["audio"]), "audio");
  assert.equal(parseLibraryFilterParam("photos"), null);
  assert.equal(parseLibraryFilterParam(undefined), null);
});
