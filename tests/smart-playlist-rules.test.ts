import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_FORM,
  filterSmartPlaylistTracks,
  validateSmartPlaylistForm,
} from "../services/music/smartPlaylistRules.ts";

test("a smart playlist reports invalid numeric fields even when text filters are valid", () => {
  assert.deepEqual(
    validateSmartPlaylistForm({
      ...EMPTY_FORM,
      name: "Jazz",
      genre: "Jazz",
      minimumPlays: "none",
    }),
    {
      error: "music.smart-playlist-number-error",
    },
  );
  assert.deepEqual(
    validateSmartPlaylistForm({
      ...EMPTY_FORM,
      name: " Jazz ",
      genre: " Jazz ",
      minimumPlays: "2",
    }),
    {
      name: "Jazz",
      criteria: { genre: "Jazz", minimumPlays: 2 },
    },
  );
});

test("smart playlist filters combine metadata, date, and play count", () => {
  const now = Date.UTC(2026, 11, 12);
  const recent = now - 86_400_000;
  const tracks = [
    { uri: "match", genre: "Jazz", creationTime: recent / 1000 },
    { uri: "no-genre", creationTime: recent },
    { uri: "no-date", genre: "Jazz" },
    { uri: "old", genre: "Jazz", creationTime: now - 8 * 86_400_000 },
    { uri: "never-played", genre: "Jazz", creationTime: recent },
  ];
  const counts = new Map(tracks.slice(0, 4).map(({ uri }) => [uri, 2]));
  assert.deepEqual(
    filterSmartPlaylistTracks(
      tracks,
      { genre: "jazz", addedWithinDays: 7, minimumPlays: 2 },
      counts,
      now,
    ).map(({ uri }) => uri),
    ["match"],
  );
});
