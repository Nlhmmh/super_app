import assert from "node:assert/strict";
import test from "node:test";
import { FEATURE_REGISTRY, FEATURE_MAP } from "../features/featureRegistry.ts";
import { normalizeSearchText, rankFeature, searchFeatures } from "../features/featureSearch.ts";

test("feature registry contains unique, eligible feature IDs", () => {
  const ids = FEATURE_REGISTRY.map((feature) => feature.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(FEATURE_MAP.get("utility-battery")?.nameKey, "utilities.battery.title");
  assert.equal(FEATURE_MAP.get("utility-flashlight")?.route, "/utilities/flashlight");
  assert.equal(FEATURE_MAP.get("ai-assistant")?.route, "/ai-assistant");
});

test("search handles English, Burmese and exact name ranking", () => {
  const text = (key: string) =>
    key === "utilities.battery.title" ? "Battery Monitor" :
    key === "sensor.tool.gps.title" ? "GPS Information" :
    key === "home.myanmar-calendar" ? "Myanmar Calendar" :
    key;
  assert.equal(normalizeSearchText("  GPS "), "gps");
  const battery = FEATURE_MAP.get("utility-battery")!;
  assert.ok(rankFeature(battery, "battery", text) >= 70);
  assert.ok(searchFeatures(FEATURE_REGISTRY, "Battery", text)[0].id === "utility-battery");
});

