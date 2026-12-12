import assert from "node:assert/strict";
import test from "node:test";
import { parseM3U } from "../services/music/m3u.ts";

test("M3U matches by URI and keeps distinct tracks that share a filename", () => {
  const first = "file:///one/song.mp3";
  const second = "file:///two/song.mp3";
  const missing = "file:///old/missing.mp3";
  const tracks = parseM3U(
    [
      "#EXTM3U",
      first,
      first,
      second,
      "#EXTINF:120,Old Artist - Old Track",
      missing,
    ].join("\r\n"),
    [
      { uri: first, title: "First title" },
      { uri: second, title: "Second title" },
    ],
  );
  assert.deepEqual(
    tracks.map((track) => track.uri),
    [first, second, missing],
  );
  assert.deepEqual(
    tracks.map((track) => track.title),
    ["First title", "Second title", "Old Track"],
  );
  assert.equal(tracks[2].artist, "Old Artist");
  assert.equal(tracks[2].duration, 120);
});

test("skipped M3U entries do not leak metadata onto the next local track", () => {
  const tracks = parseM3U(
    [
      "#EXTINF:21,Remote Artist - Remote track",
      "https://example.test/music.mp3",
      "content://media/external/audio/media/42",
    ].join("\n"),
    [],
  );
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].title, "42");
  assert.equal(tracks[0].artist, undefined);
});
