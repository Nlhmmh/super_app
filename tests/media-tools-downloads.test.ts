import assert from "node:assert/strict";
import test from "node:test";

import type { MediaDownload } from "../services/media-tools/mediaDatabase.ts";
import { getDownloadedMediaStats } from "../utils/media-tools/dashboardStats.ts";
import {
  applyHistoryClear,
  buildRenamedFilename,
  getFileExtension,
  getHistoryGroup,
  getHistorySections,
  getLibraryItems,
  getOutstandingCount,
  getQueueControls,
  getQueuePositions,
  getQueueSections,
  getRemainingSeconds,
  isHistoryItem,
  parseDownloadsTab,
  parseLibraryPreferences,
  pruneSelection,
} from "../utils/media-tools/downloadsView.ts";
import { nativeJobToMediaDownload } from "../utils/media-tools/downloadState.ts";

const download = (patch: Partial<MediaDownload>): MediaDownload => ({
  id: "d1",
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

const libraryQuery = { filter: "all", sort: "newest", query: "" } as const;

test("tab route parameter defaults to the library", () => {
  assert.equal(parseDownloadsTab(undefined), "library");
  assert.equal(parseDownloadsTab("queue"), "queue");
  assert.equal(parseDownloadsTab(["history"]), "history");
  assert.equal(parseDownloadsTab("bogus"), "library");
});

test("library preferences are validated field by field", () => {
  assert.deepEqual(parseLibraryPreferences(null), {
    filter: "all",
    sort: "newest",
    layout: "list",
  });
  assert.deepEqual(
    parseLibraryPreferences(
      JSON.stringify({ filter: "audio", sort: "size-asc", layout: "grid" }),
    ),
    { filter: "audio", sort: "size-asc", layout: "grid" },
  );
  assert.deepEqual(
    parseLibraryPreferences(JSON.stringify({ filter: "x", sort: 3, layout: "grid" })),
    { filter: "all", sort: "newest", layout: "grid" },
  );
  assert.deepEqual(parseLibraryPreferences("{not json").sort, "newest");
});

test("library only contains completed downloads that have a file", () => {
  const items = getLibraryItems(
    [
      download({ id: "ok" }),
      download({ id: "no-file", fileUri: null }),
      download({ id: "running", status: "downloading" }),
      download({ id: "failed", status: "failed" }),
      download({ id: "hidden", historyHidden: true }),
    ],
    libraryQuery,
  );
  assert.deepEqual(
    items.map((item) => item.id),
    ["ok", "hidden"].sort((a, b) => a.localeCompare(b)),
  );
});

test("library filters by media type and searches file names", () => {
  const downloads = [
    download({ id: "v", filename: "Concert Live.mp4" }),
    download({
      id: "a",
      filename: "Fujii Kaze – Free Live.m4a",
      mediaType: "audio",
      mimeType: "audio/mp4",
    }),
  ];
  assert.deepEqual(
    getLibraryItems(downloads, { ...libraryQuery, filter: "audio" }).map(
      (item) => item.id,
    ),
    ["a"],
  );
  assert.deepEqual(
    getLibraryItems(downloads, { ...libraryQuery, query: "  CONCERT " }).map(
      (item) => item.id,
    ),
    ["v"],
  );
});

test("library sorting covers date, name and size with unknown sizes last", () => {
  const downloads = [
    download({ id: "b", filename: "beta.mp4", completedAt: 2, downloadedBytes: 50 }),
    download({ id: "a", filename: "Alpha.mp4", completedAt: 3, downloadedBytes: 500 }),
    download({
      id: "c",
      filename: "charlie.mp4",
      completedAt: 1,
      downloadedBytes: 0,
      expectedBytes: null,
    }),
  ];
  const order = (sort: Parameters<typeof getLibraryItems>[1]["sort"]) =>
    getLibraryItems(downloads, { ...libraryQuery, sort }).map((item) => item.id);
  assert.deepEqual(order("newest"), ["a", "b", "c"]);
  assert.deepEqual(order("oldest"), ["c", "b", "a"]);
  assert.deepEqual(order("name-asc"), ["a", "b", "c"]);
  assert.deepEqual(order("name-desc"), ["c", "b", "a"]);
  assert.deepEqual(order("size-desc"), ["a", "b", "c"]);
  assert.deepEqual(order("size-asc"), ["b", "a", "c"]);
});

test("queue groups outstanding jobs by state and hides empty sections", () => {
  const sections = getQueueSections([
    download({ id: "done" }),
    download({ id: "q2", status: "queued", createdAt: 20 }),
    download({ id: "dl", status: "downloading" }),
    download({ id: "q1", status: "queued", createdAt: 10 }),
    download({ id: "net", status: "waiting_for_network" }),
    download({ id: "proc", status: "processing" }),
  ]);
  assert.deepEqual(
    sections.map((section) => [section.key, section.data.map((item) => item.id)]),
    [
      ["active", ["dl", "proc"]],
      ["waiting", ["net"]],
      ["queued", ["q1", "q2"]],
    ],
  );
  assert.equal(
    getOutstandingCount([
      download({ status: "paused" }),
      download({ status: "interrupted" }),
      download({ status: "failed" }),
      download({ status: "completed" }),
    ]),
    2,
  );
  const positions = getQueuePositions([
    download({ id: "late", status: "queued", createdAt: 9 }),
    download({ id: "early", status: "queued", createdAt: 1 }),
  ]);
  assert.equal(positions.get("early"), 1);
  assert.equal(positions.get("late"), 2);
});

test("remaining time is only reported with a known size and real speed", () => {
  const item = download({
    status: "downloading",
    expectedBytes: 1000,
    downloadedBytes: 400,
  });
  assert.equal(getRemainingSeconds(item, 100), 6);
  assert.equal(getRemainingSeconds(item, 0), null);
  assert.equal(getRemainingSeconds(item, undefined), null);
  assert.equal(
    getRemainingSeconds({ ...item, expectedBytes: null }, 100),
    null,
  );
});

test("native capability flags decide queue controls on Android", () => {
  const processing = download({
    status: "processing",
    canPause: false,
    canResume: false,
    canCancel: false,
  });
  assert.deepEqual(getQueueControls(processing, true), {
    pause: false,
    resume: false,
    cancel: false,
  });
  assert.deepEqual(
    getQueueControls(
      download({ status: "downloading", canPause: true, canCancel: true }),
      true,
    ),
    { pause: true, resume: false, cancel: true },
  );
  assert.equal(
    getQueueControls(download({ status: "paused" }), true).resume,
    true,
  );
});

test("history lists terminal records that are not hidden, grouped by day", () => {
  const now = new Date(2026, 11, 23, 15, 0).getTime();
  const today = new Date(2026, 11, 23, 9, 0).getTime();
  const yesterday = new Date(2026, 11, 22, 23, 0).getTime();
  const earlier = new Date(2026, 10, 1).getTime();
  assert.equal(getHistoryGroup(today, now), "today");
  assert.equal(getHistoryGroup(yesterday, now), "yesterday");
  assert.equal(getHistoryGroup(earlier, now), "earlier");

  const downloads = [
    download({ id: "c1", completedAt: today }),
    download({ id: "f1", status: "failed", completedAt: null, updatedAt: yesterday }),
    download({ id: "x1", status: "cancelled", completedAt: earlier }),
    download({ id: "hidden", completedAt: today, historyHidden: true }),
    download({ id: "active", status: "downloading" }),
  ];
  const all = getHistorySections(downloads, { filter: "all", query: "", now });
  assert.deepEqual(
    all.map((section) => [section.key, section.data.map((item) => item.id)]),
    [
      ["today", ["c1"]],
      ["yesterday", ["f1"]],
      ["earlier", ["x1"]],
    ],
  );
  const failed = getHistorySections(downloads, {
    filter: "failed",
    query: "",
    now,
  });
  assert.deepEqual(
    failed.flatMap((section) => section.data.map((item) => item.id)),
    ["f1"],
  );
});

test("clearing history never removes library files or outstanding jobs", () => {
  const downloads = [
    download({ id: "file" }),
    download({ id: "file-less", fileUri: null }),
    download({ id: "failed", status: "failed", fileUri: null }),
    download({ id: "cancelled", status: "cancelled", fileUri: null }),
    download({ id: "queued", status: "queued", fileUri: null }),
    download({ id: "paused", status: "paused", fileUri: null }),
  ];
  const libraryBefore = getLibraryItems(downloads, libraryQuery);
  const statsBefore = getDownloadedMediaStats(downloads);

  const cleared = applyHistoryClear(downloads);

  assert.deepEqual(
    cleared.map((item) => item.id),
    ["file", "queued", "paused"],
  );
  assert.equal(cleared.filter(isHistoryItem).length, 0);
  assert.deepEqual(
    getLibraryItems(cleared, libraryQuery).map((item) => item.id),
    libraryBefore.map((item) => item.id),
  );
  assert.deepEqual(getDownloadedMediaStats(cleared), statsBefore);
  assert.equal(getOutstandingCount(cleared), 2);
});

test("new native snapshots start visible in history", () => {
  const record = nativeJobToMediaDownload({
    id: "n1",
    provider: "direct",
    formatId: null,
    sourceUrl: "https://example.com/a.mp3",
    downloadUrl: "https://example.com/a.mp3",
    filename: "a.mp3",
    mimeType: "audio/mpeg",
    mediaType: "audio",
    expectedBytes: null,
    downloadedBytes: 0,
    status: "queued",
    fileUri: null,
    error: null,
    errorCode: null,
    etag: null,
    lastModified: null,
    retryCount: 0,
    nextRetryAt: null,
    resumeSupported: false,
    completedAt: null,
    canPause: false,
    canResume: false,
    canCancel: true,
    createdAt: 1,
    updatedAt: 1,
    progress: null,
    speedBytesPerSecond: null,
    etaSeconds: null,
  });
  assert.equal(record.historyHidden, false);
});

test("rename keeps the original extension and never duplicates it", () => {
  assert.equal(buildRenamedFilename("New name", "old.mp4"), "New name.mp4");
  assert.equal(buildRenamedFilename("New name.MP4", "old.mp4"), "New name.mp4");
  assert.equal(buildRenamedFilename("Live v1.2", "old.m4a"), "Live v1.2.m4a");
  assert.equal(buildRenamedFilename("   ", "old.mp4"), null);
  assert.equal(buildRenamedFilename(".mp4", "old.mp4"), null);
  assert.equal(buildRenamedFilename("plain", "no-extension"), "plain");
  assert.equal(getFileExtension("clip.webm"), "WEBM");
  assert.equal(getFileExtension("no-extension"), null);
});

test("selection is pruned by stable id when files disappear", () => {
  const pruned = pruneSelection(new Set(["a", "b", "c"]), ["c", "a", "z"]);
  assert.deepEqual([...pruned].sort(), ["a", "c"]);
});
