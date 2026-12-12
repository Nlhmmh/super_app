import {
  createDefaultPreferences,
  updateFeaturePreferences,
  PREFERENCES_KEY,
} from "../features/featurePreferences.ts";
import { createFeaturePreferencesStore } from "../services/featurePreferencesStore.ts";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { FEATURE_REGISTRY, FEATURE_MAP } from "../features/featureRegistry.ts";
import {
  normalizeSearchText,
  rankFeature,
  searchFeatures,
} from "../features/featureSearch.ts";

test("feature registry contains unique, eligible feature IDs", () => {
  const ids = FEATURE_REGISTRY.map((feature) => feature.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(
    FEATURE_MAP.get("utility-battery")?.nameKey,
    "utilities.battery.title",
  );
  assert.equal(
    FEATURE_MAP.get("utility-flashlight")?.route,
    "/utilities/flashlight",
  );
  assert.equal(FEATURE_MAP.get("ai-assistant")?.route, "/ai-assistant");
});

test("search handles English, Burmese and exact name ranking", () => {
  const text = (key: string) =>
    key === "utilities.battery.title"
      ? "Battery Monitor"
      : key === "sensor.tool.gps.title"
        ? "GPS Information"
        : key === "home.myanmar-calendar"
          ? "Myanmar Calendar"
          : key;
  assert.equal(normalizeSearchText("  GPS "), "gps");
  const battery = FEATURE_MAP.get("utility-battery")!;
  assert.ok(rankFeature(battery, "battery", text) >= 70);
  assert.ok(
    searchFeatures(FEATURE_REGISTRY, "Battery", text)[0].id ===
      "utility-battery",
  );
});

test("registry routes and feature translations resolve in both locales", () => {
  const locales = ["en-US", "my-MM"].map((locale) => ({
    locale,
    messages: JSON.parse(
      readFileSync(
        new URL(`../locales/${locale}/translation.json`, import.meta.url),
        "utf8",
      ),
    ),
  }));

  for (const feature of FEATURE_REGISTRY) {
    const route =
      typeof feature.route === "string"
        ? feature.route.split("?")[0]
        : feature.route.pathname;
    const directory = new URL(
      `../app/${route.replace(/^\//, "")}`,
      import.meta.url,
    );
    assert.ok(
      existsSync(new URL(`${directory.href}.tsx`)) ||
        existsSync(new URL(`${directory.href}/index.tsx`)),
      `Missing route ${route} for ${feature.id}`,
    );

    for (const { locale, messages } of locales) {
      for (const key of [feature.nameKey, feature.descriptionKey]) {
        const value = key
          .split(".")
          .reduce((branch, part) => branch?.[part], messages);
        assert.ok(
          typeof value === "string" && value.trim(),
          `Missing ${locale} translation ${key}`,
        );
      }
    }
  }
});

test("a stale drag order retains new favourites and removes duplicate IDs", () => {
  const preferences = {
    ...createDefaultPreferences(),
    favouriteIds: ["music", "calendar", "ai-assistant"],
  };
  const reordered = updateFeaturePreferences(preferences, {
    type: "reorder-favourites",
    featureIds: ["calendar", "music", "calendar", "missing"],
  });
  assert.deepEqual(reordered.favouriteIds, [
    "calendar",
    "music",
    "ai-assistant",
  ]);
  assert.deepEqual(preferences.favouriteIds, [
    "music",
    "calendar",
    "ai-assistant",
  ]);
});

test("a provider restarted during rapid reordering reads the latest saved order", async () => {
  let raw: string | null = null;
  const writes: string[] = [];
  let releaseFirstWrite: () => void = () => {};
  const firstWrite = new Promise<void>((resolve) => {
    releaseFirstWrite = resolve;
  });
  const store = createFeaturePreferencesStore({
    async getItem() {
      return raw;
    },
    async setItem(key, value) {
      assert.equal(key, PREFERENCES_KEY);
      writes.push(value);
      if (writes.length === 1) await firstWrite;
      raw = value;
    },
  });
  const initial = {
    ...createDefaultPreferences(),
    favouriteIds: ["music", "calendar"],
  };
  const reordered = updateFeaturePreferences(initial, {
    type: "reorder-favourites",
    featureIds: ["calendar", "music"],
  });
  const first = store.save(initial);
  const second = store.save(reordered);
  const restarted = store.load();
  await Promise.resolve();
  assert.equal(writes.length, 1);
  releaseFirstWrite();
  await Promise.all([first, second]);
  assert.deepEqual((await restarted).favouriteIds, ["calendar", "music"]);
});
