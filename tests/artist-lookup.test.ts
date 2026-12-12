import assert from "node:assert/strict";
import test from "node:test";

import {
  findBestAlternativeCandidate,
  findReliableArtist,
} from "../services/music/artist/artistMatching.ts";
import { resolveArtistFromProviders } from "../services/music/artist/artistProviderResolution.ts";

test("MusicBrainz rejects ambiguous titles without an album and matches an exact album when supplied", () => {
  const response = {
    count: 2,
    recordings: [
      {
        title: "Home",
        score: 99,
        length: 180000,
        "artist-credit": ["First artist"],
        releases: [{ title: "First album" }],
      },
      {
        title: "Home",
        score: 99,
        length: 180000,
        "artist-credit": ["Second artist"],
        releases: [{ title: "Second album" }],
      },
    ],
  };
  const track = { uri: "file:///music/home.mp3", duration: 180 };
  assert.equal(findReliableArtist(response, track, "Home"), null);
  assert.equal(
    findReliableArtist(response, { ...track, album: "Second album" }, "Home"),
    "Second artist",
  );
  assert.equal(
    findReliableArtist(response, { ...track, album: "Missing album" }, "Home"),
    null,
  );
});

test("fallback ranking still uses duration when an album tag is absent", () => {
  const first = { title: "Home", artist: "First artist", durationMs: 151000 };
  const second = { title: "Home", artist: "Second artist", durationMs: 180000 };
  assert.equal(
    findBestAlternativeCandidate(
      [first, second],
      2,
      { uri: "local", duration: 180 },
      "Home",
      null,
    ),
    second,
  );
});

test("provider resolution handles unavailable networks and preserves the latest retry window", async () => {
  assert.deepEqual(
    await resolveArtistFromProviders(
      async () => ({ status: "unavailable" }),
      async () => ({ status: "no-match" }),
      async () => ({ status: "unavailable" }),
    ),
    { status: "unavailable" },
  );

  assert.deepEqual(
    await resolveArtistFromProviders(
      async () => ({ status: "retry", retryAt: 2000 }),
      async () => ({ status: "retry", retryAt: 4000 }),
      async () => ({ status: "unavailable" }),
    ),
    { status: "retry", retryAt: 4000 },
  );
});
