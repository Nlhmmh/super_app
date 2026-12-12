import { buildStationSearchQuery } from "../utils/radioStationSearch.ts";
import assert from "node:assert/strict";
import test from "node:test";
import type { station } from "../utils/models.ts";
import { deduplicateRadioStations } from "../utils/radioStations.ts";

const makeStation = (
  stationuuid: string,
  url: string,
  overrides: Partial<station> = {},
): station => ({
  stationuuid,
  name: stationuuid,
  url,
  url_resolved: url,
  homepage: "",
  favicon: "",
  tags: "",
  country: "",
  countrycode: "",
  state: "",
  language: "",
  languagecodes: "",
  codec: "",
  bitrate: 0,
  clickcount: 0,
  geo_lat: 0,
  geo_long: 0,
  votes: 0,
  ...overrides,
});

test("deduplicates stations with the same stream URL", () => {
  const first = makeStation("custom-dhamma", "https://radio.example/live");
  const duplicate = makeStation("api-dhamma", "https://radio.example/live/");
  const unique = makeStation("other", "https://other.example/live");

  assert.deepEqual(deduplicateRadioStations([first, duplicate, unique]), [
    first,
    unique,
  ]);
});

test("deduplicates repeated station IDs even if stream URLs differ", () => {
  const first = makeStation("same-id", "https://radio.example/live");
  const duplicate = makeStation("same-id", "https://mirror.example/live");

  assert.deepEqual(deduplicateRadioStations([first, duplicate]), [first]);
});

test("station searches send raw filter values as single URL parameters", () => {
  const query = buildStationSearchQuery(
    {
      mode: "international",
      name: " မြန်မာ & Jazz + Rock ",
      country: "unselected",
      language: "my",
      tag: "rhythm & blues",
    },
    10,
    10,
    "Burmese",
  );

  assert.equal(query.get("offset"), "10");
  assert.equal(query.get("name"), "မြန်မာ & Jazz + Rock");
  assert.equal(query.get("tag"), "rhythm & blues");
  assert.equal(query.get("language"), "Burmese");
  assert.equal(query.has("countrycode"), false);

  const burmese = buildStationSearchQuery(
    { mode: "burmese", name: "ignored" },
    0,
    10,
  );
  assert.equal(burmese.get("countrycode"), "MM");
  assert.equal(burmese.has("name"), false);
});
