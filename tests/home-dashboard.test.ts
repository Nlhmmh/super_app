import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  cleanPreferences,
  createDefaultPreferences,
  DEFAULT_DASHBOARD,
  migrateLegacyDashboard,
  PREFERENCES_KEY,
  updateFeaturePreferences,
} from "../features/featurePreferences.ts";
import { FEATURE_MAP } from "../features/featureRegistry.ts";
import type { MediaDownload } from "../services/media-tools/mediaDatabase.ts";
import { createFeaturePreferencesStore } from "../services/featurePreferencesStore.ts";
import {
  countCachedLibraryTracks,
  getGreetingKey,
  getHomeDownloadActivity,
  getHomeWeatherStatus,
  getMiniPlayerStatus,
} from "../utils/home/homeSummaries.ts";

const ids = (sections: readonly { id: string }[]) => sections.map((s) => s.id);
const NEW_DEFAULT = [
  "profile",
  "search",
  "featured",
  "discover",
  "favourites",
  "utilities",
  "recent",
  "useful-links",
];
const LEGACY_DEFAULT = [
  { id: "profile", visible: true },
  { id: "search", visible: true },
  { id: "favourites", visible: true },
  { id: "recent", visible: true },
  { id: "modules", visible: true },
  { id: "useful-links", visible: true },
];

test("new users get the entertainment-first layout", () => {
  const defaults = createDefaultPreferences();
  assert.equal(defaults.version, 2);
  assert.deepEqual(ids(defaults.dashboard), NEW_DEFAULT);
  assert.ok(defaults.dashboard.every((section) => section.visible));
});

test("an untouched legacy default migrates to the new default", () => {
  const migrated = cleanPreferences({ version: 1, dashboard: LEGACY_DEFAULT });
  assert.deepEqual(ids(migrated.dashboard), NEW_DEFAULT);
  assert.equal(migrated.version, 2);
});

test("a customized legacy layout keeps order and visibility", () => {
  const custom = [
    { id: "search", visible: true },
    { id: "modules", visible: true },
    { id: "profile", visible: false },
    { id: "favourites", visible: true },
    { id: "recent", visible: false },
    { id: "useful-links", visible: true },
  ];
  const { dashboard } = cleanPreferences({ version: 1, dashboard: custom });
  assert.deepEqual(ids(dashboard), [
    "search",
    "featured",
    "discover",
    "utilities",
    "profile",
    "favourites",
    "recent",
    "useful-links",
  ]);
  assert.equal(dashboard.find((s) => s.id === "profile")?.visible, false);
  assert.equal(dashboard.find((s) => s.id === "recent")?.visible, false);
});

test("hidden legacy modules hide the sections that replace them", () => {
  const custom = LEGACY_DEFAULT.map((section) =>
    section.id === "modules" ? { ...section, visible: false } : section,
  );
  const migrated = migrateLegacyDashboard(custom);
  for (const id of ["featured", "discover", "utilities"]) {
    assert.equal(migrated.find((s) => s.id === id)?.visible, false, id);
  }
  // Unversioned data is treated as legacy too.
  const { dashboard } = cleanPreferences({ dashboard: custom });
  assert.equal(dashboard.find((s) => s.id === "featured")?.visible, false);
});

test("version 2 layouts are not migrated again", () => {
  const saved = [...DEFAULT_DASHBOARD]
    .reverse()
    .map((section) =>
      section.id === "featured" ? { ...section, visible: false } : section,
    );
  const { dashboard } = cleanPreferences({ version: 2, dashboard: saved });
  assert.deepEqual(ids(dashboard), ids(saved));
  assert.equal(dashboard.find((s) => s.id === "featured")?.visible, false);
});

test("obsolete, unknown and duplicate section ids are dropped safely", () => {
  const { dashboard } = cleanPreferences({
    version: 2,
    dashboard: [
      { id: "modules", visible: true },
      { id: "mystery", visible: true },
      { id: "search", visible: true },
      { id: "search", visible: false },
      { id: "recent", visible: "yes" },
      null,
    ],
  });
  assert.deepEqual([...ids(dashboard)].sort(), [...NEW_DEFAULT].sort());
  assert.equal(dashboard[0].id, "search");
  assert.equal(dashboard[0].visible, true);
});

test("migration preserves favourites, recent usage and search history", async () => {
  const legacy = {
    version: 1,
    favouriteIds: ["music", "calendar"],
    recent: [{ featureId: "radio", lastUsedAt: 5, accessCount: 2 }],
    searchHistory: ["battery"],
    dashboard: LEGACY_DEFAULT,
  };
  const storage = new Map([[PREFERENCES_KEY, JSON.stringify(legacy)]]);
  const store = createFeaturePreferencesStore({
    getItem: async (key) => storage.get(key) ?? null,
    setItem: async (key, value) => {
      storage.set(key, value);
    },
  });
  const loaded = await store.load();
  assert.deepEqual(loaded.favouriteIds, ["music", "calendar"]);
  assert.deepEqual(loaded.recent, legacy.recent);
  assert.deepEqual(loaded.searchHistory, ["battery"]);
  assert.deepEqual(ids(loaded.dashboard), NEW_DEFAULT);
  // Saved again as version 2, a reload keeps the user's next customization.
  const customized = updateFeaturePreferences(loaded, {
    type: "set-dashboard",
    dashboard: loaded.dashboard.map((section) =>
      section.id === "discover" ? { ...section, visible: false } : section,
    ),
  });
  await store.save(customized);
  const reloaded = await store.load();
  assert.equal(reloaded.dashboard.find((s) => s.id === "discover")?.visible, false);
  assert.equal(
    updateFeaturePreferences(reloaded, { type: "reset-dashboard" }).dashboard
      .every((section) => section.visible),
    true,
  );
});

test("every Home destination is a registered feature", () => {
  for (const id of [
    "music",
    "music-playlists",
    "media-tools",
    "media-tools-downloader",
    "media-tools-downloads",
    "media-tools-player",
    "radio",
    "calendar",
    "ai-assistant",
    "health-lifestyle",
    "sensor",
    "utilities",
    "weather-astronomy",
    "everyday-tools",
  ]) {
    assert.ok(FEATURE_MAP.has(id), id);
  }
  assert.equal(FEATURE_MAP.get("media-tools-downloader")?.route, "/media-tools/downloader");
  assert.equal(FEATURE_MAP.get("media-tools-downloads")?.route, "/media-tools/downloads");
  assert.equal(FEATURE_MAP.get("media-tools-player")?.route, "/media-tools/player");
});

test("Home strings and section labels exist in both locales", () => {
  const keys = [
    "home.greeting.morning",
    "home.headerWeather.outdated",
    "home.customizeDashboard",
    "home.musicHero.openLibrary",
    "home.mediaHero.tagline",
    "home.mediaHero.openQueue",
    "home.discover.title",
    "home.utilities.allTools",
    "home.recentOptions",
    "home.miniPlayer.live",
    "home.miniPlayer.connecting",
    ...DEFAULT_DASHBOARD.map(
      (section) => `featurePreferences.sections.${section.id}`,
    ),
  ];
  for (const locale of ["en-US", "my-MM"]) {
    const messages: unknown = JSON.parse(
      readFileSync(
        new URL(`../locales/${locale}/translation.json`, import.meta.url),
        "utf8",
      ),
    );
    for (const key of keys) {
      const value = key
        .split(".")
        .reduce<unknown>(
          (branch, part) =>
            typeof branch === "object" && branch !== null
              ? (branch as Record<string, unknown>)[part]
              : undefined,
          messages,
        );
      assert.equal(typeof value, "string", `${locale}: ${key}`);
    }
  }
});

test("library song count reads the existing index without scanning", () => {
  assert.equal(countCachedLibraryTracks(null), null);
  assert.equal(countCachedLibraryTracks("{broken"), null);
  assert.equal(countCachedLibraryTracks(JSON.stringify({ version: 1, tracks: [] })), null);
  assert.equal(
    countCachedLibraryTracks(
      JSON.stringify({
        version: 2,
        updatedAt: 1,
        tracks: [
          { uri: "a", title: "A" },
          { uri: "b", title: "B" },
          { uri: "c" },
          null,
        ],
      }),
    ),
    2,
  );
  assert.equal(
    countCachedLibraryTracks(JSON.stringify({ version: 2, updatedAt: 1, tracks: [] })),
    0,
  );
});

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
    downloadedBytes: 250,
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

test("download activity is hidden without outstanding jobs", () => {
  assert.equal(getHomeDownloadActivity([]), null);
  assert.equal(
    getHomeDownloadActivity([
      download({ status: "completed" }),
      download({ id: "d2", status: "failed" }),
      download({ id: "d3", status: "cancelled" }),
    ]),
    null,
  );
});

test("download activity reports real progress only when measurable", () => {
  const active = getHomeDownloadActivity([
    download({}),
    download({ id: "d2", status: "queued", filename: "next.mp4" }),
  ]);
  assert.equal(active?.outstandingCount, 2);
  assert.equal(active?.status, "downloading");
  assert.equal(active?.title, "video.mp4");
  assert.equal(active?.progressRatio, 0.25);

  const unknownSize = getHomeDownloadActivity([
    download({ expectedBytes: null }),
  ]);
  assert.equal(unknownSize?.progressRatio, null);

  const queued = getHomeDownloadActivity([download({ status: "queued" })]);
  assert.equal(queued?.status, "queued");
  assert.equal(queued?.progressRatio, null);

  const interrupted = getHomeDownloadActivity([
    download({ status: "interrupted" }),
  ]);
  assert.equal(interrupted?.status, "interrupted");
  assert.equal(interrupted?.progressRatio, null);
});

test("mini-player status is accurate for music and radio", () => {
  const status = (isRadio: boolean, isPlaying: boolean, isLoading = false) =>
    getMiniPlayerStatus({ isRadio, isPlaying, isLoading });
  assert.equal(status(false, true), "now-playing");
  // Paused and restored sessions never claim "Now playing".
  assert.equal(status(false, false), "paused");
  assert.equal(status(false, false, true), "paused");
  assert.equal(status(true, true), "live");
  assert.equal(status(true, false, true), "connecting");
  assert.equal(status(true, false), "paused");
});

test("greeting follows local time", () => {
  assert.equal(getGreetingKey(4), "evening");
  assert.equal(getGreetingKey(5), "morning");
  assert.equal(getGreetingKey(11), "morning");
  assert.equal(getGreetingKey(12), "afternoon");
  assert.equal(getGreetingKey(17), "afternoon");
  assert.equal(getGreetingKey(18), "evening");
});

test("header weather states cover loading, outdated and unavailable", () => {
  const state = (
    hasForecast: boolean,
    cacheStale: boolean,
    refreshing: boolean,
    refreshFailed: boolean,
  ) =>
    getHomeWeatherStatus({ hasForecast, cacheStale, refreshing, refreshFailed });
  assert.equal(state(false, true, true, false), "loading");
  assert.equal(state(false, true, false, true), "unavailable");
  assert.equal(state(true, false, false, false), "ready");
  assert.equal(state(true, true, true, false), "ready");
  assert.equal(state(true, true, false, true), "stale");
});

test("weather tone follows condition code and day/night", async () => {
  const { getWeatherTone } = await import("../utils/home/homeSummaries.ts");
  assert.equal(getWeatherTone(0, true), "sunny");
  assert.equal(getWeatherTone(0, false), "night");
  assert.equal(getWeatherTone(2, true), "cloudy");
  assert.equal(getWeatherTone(45, true), "fog");
  assert.equal(getWeatherTone(61, true), "rain");
  assert.equal(getWeatherTone(73, false), "snow");
  assert.equal(getWeatherTone(85, true), "snow");
  assert.equal(getWeatherTone(95, true), "storm");
  assert.equal(getWeatherTone(null, true), "cloudy");
});

test("today's temperature range matches the current local date only", async () => {
  const { getTodayTemperatureRange } = await import("../utils/home/homeSummaries.ts");
  const daily = [
    { date: "2026-12-22", tempMax: 30, tempMin: 20 },
    { date: "2026-12-23", tempMax: 31.6, tempMin: 18.2 },
  ];
  assert.deepEqual(getTodayTemperatureRange(daily, "2026-12-23T14:00"), { max: 31.6, min: 18.2 });
  assert.equal(getTodayTemperatureRange(daily, "2026-12-25T09:00"), null);
  assert.equal(getTodayTemperatureRange([], "2026-12-23T09:00"), null);
});
