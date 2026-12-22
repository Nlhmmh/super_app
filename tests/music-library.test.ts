import {
  getAdjacentQueueIndex,
  moveTrackInQueue,
  shuffleTracks,
} from "../services/music/playbackQueue.ts";
import assert from "node:assert/strict";
import test from "node:test";

import {
  getMusicDisplayTitle,
  getMusicTrackTitle as formatMusicTrackTitle,
} from "../components/music/musicDisplayUtils.ts";
import {
  filterMusicTracks,
  indexTrack,
  mergeTracks,
  orderTracksByDiscovery,
  sortMusicTracks,
  type IndexedMusicTrack,
} from "../components/music/musicLibraryUtils.ts";
import {
  expectPlaylistIndex,
  isStaleRebuildStatus,
  PLAYLIST_REBUILD_STATUS_WINDOW_MS,
  shouldClearPlaylistPlaybackIntent,
} from "../components/music/musicPlaybackUtils.ts";
import { calculateWaveform } from "../components/music/visualizerProcessing.ts";
import {
  MINI_PLAYER_HEIGHT,
  getMusicLibraryBottomPadding,
} from "../components/music/miniPlayerLayout.ts";
import {
  countActiveMusicFilters,
  parseMusicLibraryFilters,
} from "../utils/musicFilters.ts";
import {
  isSameLibrarySelection,
  orderTracksByPlaylist,
  resolveLibrarySelection,
} from "../utils/musicLibrarySelection.ts";
import {
  getMusicProgressDuration,
  getMusicPlayerHeightAfterGesture,
  getMusicPlayerSheetTranslateY,
  getMusicProgressRatio,
  shouldExpandMusicPlayerAfterGesture,
} from "../components/music/musicMotionUtils.ts";

test("music playback intent survives transient playlist buffering", () => {
  assert.equal(
    shouldClearPlaylistPlaybackIntent(
      {
        playing: false,
        isBuffering: true,
        didJustFinish: false,
        currentTime: 20,
        duration: 60,
      },
      true,
    ),
    false,
  );
  assert.equal(
    shouldClearPlaylistPlaybackIntent(
      {
        playing: false,
        isBuffering: false,
        didJustFinish: false,
        currentTime: 20,
        duration: 60,
      },
      true,
    ),
    true,
  );
});

test("a stop at the end of track 2 preserves playback intent for track 3", () => {
  const outgoingStatus = {
    playing: false,
    isBuffering: false,
    didJustFinish: false,
    currentTime: 59.8,
    duration: 60,
  };

  assert.equal(shouldClearPlaylistPlaybackIntent(outgoingStatus, true), false);
  assert.equal(shouldClearPlaylistPlaybackIntent(outgoingStatus, false), true);
  assert.equal(
    shouldClearPlaylistPlaybackIntent({ ...outgoingStatus, duration: 0 }, true),
    true,
  );
});

test("music track titles remove extensions and normalize filename fallback text", () => {
  assert.equal(
    formatMusicTrackTitle("Shwe_Htoo_-_DOE___Feat_Shwe_Hmone_Yati___"),
    "DOE feat. Shwe Hmone Yati",
  );
  assert.equal(formatMusicTrackTitle("  ရွှေမြင် _ သီချင်း.mp3 "), "ရွှေမြင် သီချင်း");
});

test("minimal visualizer waveform captures sampled peak amplitudes in reusable buffers", () => {
  const waveform = new Float32Array(4);
  const result = calculateWaveform(
    [0.1, -0.8, 0.2, 0.4, -0.1, 0.6, 0, -0.2],
    waveform,
  );
  assert.equal(result, waveform);
  [0.8, 0.4, 0.6, 0.2].forEach((expected, index) => {
    assert.ok(Math.abs(result[index] - expected) < 0.00001);
  });
});

test("music track title formatting preserves embedded metadata and mixed scripts", () => {
  assert.equal(formatMusicTrackTitle("မြန်မာ (Official Lyrics)"), "မြန်မာ");
  assert.equal(formatMusicTrackTitle("Artist - မြန်မာစကား.mp3"), "မြန်မာစကား");
});

test("approved Artist - Song Title overrides are displayed verbatim", () => {
  assert.equal(
    getMusicDisplayTitle("Eminem - Lose Yourself", true),
    "Eminem - Lose Yourself",
  );
  assert.equal(
    getMusicDisplayTitle("ရွှေထူး - ချစ်သူ", true),
    "ရွှေထူး - ချစ်သူ",
  );
  // Filename-derived titles keep the existing cleanup formatting.
  assert.equal(getMusicDisplayTitle("Eminem - Lose Yourself"), "Lose Yourself");
  assert.equal(getMusicDisplayTitle("Eminem - Lose Yourself", false), "Lose Yourself");
  assert.equal(getMusicDisplayTitle("", true), "");
});

test("music playback progress stays clamped and handles unavailable duration", () => {
  assert.equal(getMusicProgressRatio(250, 1000), 0.25);
  assert.equal(getMusicProgressRatio(-1, 1000), 0);
  assert.equal(getMusicProgressRatio(1200, 1000), 1);
  assert.equal(getMusicProgressRatio(100, 0), 0);
  assert.equal(getMusicProgressRatio(Number.NaN, 1000), 0);
});

test("music player swipe height expands upward and clamps to its bounds", () => {
  assert.equal(getMusicPlayerHeightAfterGesture(100, -80, 100, 300), 180);
  assert.equal(getMusicPlayerHeightAfterGesture(300, 80, 100, 300), 220);
  assert.equal(getMusicPlayerHeightAfterGesture(100, -400, 100, 300), 300);
  assert.equal(getMusicPlayerHeightAfterGesture(100, 400, 100, 300), 100);
});

test("music player sheet slides by its visible height only", () => {
  // Collapsed: the same offset whatever the measured expanded height is.
  assert.equal(getMusicPlayerSheetTranslateY(80, 600), -80);
  assert.equal(getMusicPlayerSheetTranslateY(80, 420), -80);
  assert.equal(getMusicPlayerSheetTranslateY(600, 600), -600);
  // Spring overshoot never lifts the sheet off its bottom edge.
  assert.equal(getMusicPlayerSheetTranslateY(700, 600), -600);
  assert.equal(getMusicPlayerSheetTranslateY(-5, 600), -0);
});

test("music player drag settles using distance and directional velocity", () => {
  assert.equal(shouldExpandMusicPlayerAfterGesture(60, 100, 0), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(40, 100, 0), false);
  assert.equal(shouldExpandMusicPlayerAfterGesture(20, 100, -0.6), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(80, 100, 0.6), false);
});

test("queue traversal and reordering preserve playback boundaries", () => {
  assert.equal(getAdjacentQueueIndex(2, 3, 1, false), -1);
  assert.equal(getAdjacentQueueIndex(2, 3, 1, true), 0);
  assert.equal(getAdjacentQueueIndex(0, 3, -1, true), 2);
  assert.equal(getAdjacentQueueIndex(0, 0, 1, true), -1);

  const tracks = [{ uri: "first" }, { uri: "second" }, { uri: "third" }];
  assert.deepEqual(
    moveTrackInQueue(tracks, "first", 99)?.map((track) => track.uri),
    ["second", "third", "first"],
  );
  assert.equal(moveTrackInQueue(tracks, "missing", 0), null);
  assert.deepEqual(
    shuffleTracks(tracks, () => 0),
    [tracks[1], tracks[2], tracks[0]],
  );
  assert.equal(tracks[0].uri, "first");
});

test("mini player follows playback intervals and snaps on discontinuities", () => {
  assert.equal(getMusicProgressDuration(500, 750), 250);
  assert.equal(getMusicProgressDuration(500, 1500), 1000);
  assert.equal(getMusicProgressDuration(500, 500), 0);
  assert.equal(getMusicProgressDuration(500, 250), 0);
  assert.equal(getMusicProgressDuration(500, 9000), 0);
  assert.equal(getMusicProgressDuration(NaN, 500), 0);
});

test("shared sort/filter utilities match library screen behavior", () => {
  const mk = (
    uri: string,
    title: string,
    patch: Partial<IndexedMusicTrack> = {},
  ): IndexedMusicTrack => ({
    uri,
    title,
    searchIndex: `${title} ${patch.artist ?? ""}`.toLocaleLowerCase(),
    ...patch,
  });
  const tracks = [
    mk("file:///b.mp3", "Beta Song", { artist: "Singer B", creationTime: 200 }),
    mk("file:///a.mp3", "Alpha Song", { artist: "Singer A", creationTime: 100 }),
    mk("file:///short.mp3", "Alpha Jingle", { duration: 10, creationTime: 300 }),
    mk("file:///rec.mp3", "Alpha Call", {
      uri: "file:///Recordings/call.mp3",
      creationTime: 400,
    }),
  ];
  assert.deepEqual(
    sortMusicTracks(tracks, "name-asc").map((track) => track.title),
    ["Alpha Call", "Alpha Jingle", "Alpha Song", "Beta Song"],
  );
  assert.deepEqual(
    sortMusicTracks(tracks, "newest").map((track) => track.uri),
    ["file:///Recordings/call.mp3", "file:///short.mp3", "file:///b.mp3", "file:///a.mp3"],
  );
  assert.deepEqual(
    sortMusicTracks(tracks, "artist").map((track) => track.artist),
    [undefined, undefined, "Singer A", "Singer B"],
  );
  assert.deepEqual(
    sortMusicTracks(tracks, "duration").map((track) => track.uri),
    ["file:///short.mp3", "file:///b.mp3", "file:///a.mp3", "file:///Recordings/call.mp3"],
  );
  const base = {
    query: "alpha",
    showFavoritesOnly: false,
    favoriteUris: new Set<string>(),
    minimumDurationSeconds: 30,
    hideCallRecordings: true,
  };
  assert.deepEqual(
    filterMusicTracks(tracks, base).map((track) => track.title),
    ["Alpha Song"],
  );
  assert.deepEqual(
    filterMusicTracks(tracks, {
      ...base,
      minimumDurationSeconds: 0,
      hideCallRecordings: false,
    }).map((track) => track.title),
    ["Alpha Song", "Alpha Jingle", "Alpha Call"],
  );
  assert.deepEqual(
    filterMusicTracks(tracks, {
      ...base,
      query: "",
      showFavoritesOnly: true,
      favoriteUris: new Set(["file:///b.mp3"]),
      minimumDurationSeconds: 0,
      hideCallRecordings: false,
    }).map((track) => track.title),
    ["Beta Song"],
  );
  // Combined search + sort + minimum duration + recordings filter.
  const combined = filterMusicTracks(
    sortMusicTracks(tracks, "name-asc"),
    {
      ...base,
      query: "alpha",
      minimumDurationSeconds: 15,
    },
  ).map((track) => track.title);
  assert.deepEqual(combined, ["Alpha Song"]);
});

test("minimum duration filter uses second boundaries and keeps unknown durations", () => {
  const track = (
    uri: string,
    duration: number | undefined,
  ): IndexedMusicTrack => ({ uri, title: uri, searchIndex: uri, duration });
  const tracks = [
    track("file:///a-14.mp3", 14),
    track("file:///b-15.mp3", 15),
    track("file:///c-29.mp3", 29),
    track("file:///d-30.mp3", 30),
    track("file:///e-unknown.mp3", undefined),
    track("file:///f-zero.mp3", 0),
  ];
  const options = {
    query: "",
    showFavoritesOnly: false,
    favoriteUris: new Set<string>(),
    hideCallRecordings: false,
  };
  assert.deepEqual(
    filterMusicTracks(tracks, { ...options, minimumDurationSeconds: 0 }).map(
      (item) => item.uri,
    ),
    tracks.map((item) => item.uri),
  );
  assert.deepEqual(
    filterMusicTracks(tracks, { ...options, minimumDurationSeconds: 15 }).map(
      (item) => item.uri,
    ),
    [
      "file:///b-15.mp3",
      "file:///c-29.mp3",
      "file:///d-30.mp3",
      "file:///e-unknown.mp3",
      "file:///f-zero.mp3",
    ],
  );
  assert.deepEqual(
    filterMusicTracks(tracks, { ...options, minimumDurationSeconds: 30 }).map(
      (item) => item.uri,
    ),
    [
      "file:///d-30.mp3",
      "file:///e-unknown.mp3",
      "file:///f-zero.mp3",
    ],
  );
  assert.deepEqual(
    filterMusicTracks(tracks, {
      ...options,
      minimumDurationSeconds: 30,
      hideCallRecordings: true,
    }).map((item) => item.uri),
    ["file:///d-30.mp3", "file:///e-unknown.mp3", "file:///f-zero.mp3"],
  );
});

test("music filter preferences parse, migrate and count active criteria", () => {
  assert.deepEqual(parseMusicLibraryFilters(null), {
    minimumDurationSeconds: 30,
    hideRecordings: true,
  });
  assert.deepEqual(
    parseMusicLibraryFilters({
      minimumDurationSeconds: 15,
      hideRecordings: false,
    }),
    { minimumDurationSeconds: 15, hideRecordings: false },
  );
  // Corrupted or unknown values fall back per field.
  assert.deepEqual(
    parseMusicLibraryFilters({
      minimumDurationSeconds: 20,
      hideRecordings: "yes",
    }),
    { minimumDurationSeconds: 30, hideRecordings: true },
  );
  assert.deepEqual(parseMusicLibraryFilters("broken"), {
    minimumDurationSeconds: 30,
    hideRecordings: true,
  });

  assert.equal(
    countActiveMusicFilters({ minimumDurationSeconds: 0, hideRecordings: false }),
    0,
  );
  assert.equal(
    countActiveMusicFilters({ minimumDurationSeconds: 15, hideRecordings: false }),
    1,
  );
  assert.equal(
    countActiveMusicFilters({ minimumDurationSeconds: 30, hideRecordings: false }),
    1,
  );
  assert.equal(
    countActiveMusicFilters({ minimumDurationSeconds: 0, hideRecordings: true }),
    1,
  );
  assert.equal(
    countActiveMusicFilters({ minimumDurationSeconds: 30, hideRecordings: true }),
    2,
  );
});

test("library merge keeps unchanged tracks and preserves looked-up artists", () => {
  const cached = indexTrack({
    uri: "file:///a.mp3",
    title: "Alpha",
    artist: "Found Artist",
    duration: 120,
  });
  const rescanned = indexTrack({ uri: "file:///a.mp3", title: "Alpha", duration: 120 });
  const fresh = indexTrack({ uri: "file:///b.mp3", title: "Beta", artist: "B" });

  const [merged] = mergeTracks([cached], [rescanned]);
  assert.equal(merged.artist, "Found Artist");
  assert.ok(merged.searchIndex.includes("found artist"));

  const unchanged = mergeTracks([fresh]);
  assert.equal(unchanged[0], fresh);
});

test("rescanned library keeps media-library order for the quick change check", () => {
  const a = indexTrack({ uri: "file:///a.mp3", title: "A" });
  const b = indexTrack({ uri: "file:///b.mp3", title: "B" });
  const c = indexTrack({ uri: "file:///c.mp3", title: "C" });
  // Cached order a, b; device now returns the new file c first, and a was deleted.
  const merged = mergeTracks([a, b].filter((t) => t.uri !== "file:///a.mp3"), [c, b]);
  assert.deepEqual(
    orderTracksByDiscovery(merged, [c, b, c]).map((track) => track.uri),
    ["file:///c.mp3", "file:///b.mp3"],
  );
});

test("player accepts deliberate slow pulls in both directions on tall screens", () => {
  assert.equal(shouldExpandMusicPlayerAfterGesture(100, 640, -0.2), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(30, 640, -0.2), false);
  assert.equal(shouldExpandMusicPlayerAfterGesture(540, 640, 0.2, true), false);
  assert.equal(shouldExpandMusicPlayerAfterGesture(610, 640, 0.2, true), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(0, 0, -1), false);
});

test("music library reserves space for the docked mini-player", () => {
  assert.equal(getMusicLibraryBottomPadding(0), MINI_PLAYER_HEIGHT + 16);
  assert.equal(
    getMusicLibraryBottomPadding(24),
    MINI_PLAYER_HEIGHT + 24 + 16,
  );
  assert.equal(getMusicLibraryBottomPadding(-5), MINI_PLAYER_HEIGHT + 16);
});

test("library selection falls back safely and orders playlist tracks", () => {
  const favourites = { type: "favourites" } as const;
  const playlist = { type: "playlist", playlistId: "p1" } as const;
  assert.deepEqual(resolveLibrarySelection(favourites, ["p1"]), favourites);
  assert.deepEqual(resolveLibrarySelection(playlist, ["p1", "p2"]), playlist);
  assert.deepEqual(resolveLibrarySelection(playlist, ["p2"]), { type: "all" });
  assert.deepEqual(resolveLibrarySelection(playlist, []), { type: "all" });

  assert.equal(isSameLibrarySelection(playlist, { type: "playlist", playlistId: "p1" }), true);
  assert.equal(isSameLibrarySelection(playlist, { type: "playlist", playlistId: "p2" }), false);
  assert.equal(isSameLibrarySelection({ type: "all" }, favourites), false);

  const tracks = [
    { uri: "file:///c.mp3", title: "C" },
    { uri: "file:///a.mp3", title: "A" },
    { uri: "file:///b.mp3", title: "B" },
  ];
  const ordered = orderTracksByPlaylist(tracks, [
    "file:///b.mp3",
    "file:///missing.mp3",
    "file:///a.mp3",
  ]);
  assert.deepEqual(
    ordered.map((track) => track.uri),
    ["file:///b.mp3", "file:///a.mp3"],
  );
  // The source array is never reordered in place.
  assert.deepEqual(
    tracks.map((track) => track.uri),
    ["file:///c.mp3", "file:///a.mp3", "file:///b.mp3"],
  );
});

test("playlist rebuild statuses before skipTo are stale (no queue[0] flicker)", () => {
  const expected = expectPlaylistIndex(4, 1_000);
  // clear() and add() report index 0 before skipTo(4) lands.
  assert.equal(isStaleRebuildStatus(expected, 0, 1_010), true);
  assert.equal(isStaleRebuildStatus(expected, 4, 1_020), false);
  // A skipTo that never lands cannot freeze the UI.
  assert.equal(
    isStaleRebuildStatus(expected, 0, 1_000 + PLAYLIST_REBUILD_STATUS_WINDOW_MS),
    false,
  );
  assert.equal(isStaleRebuildStatus(null, 0, 1_010), false);
  // Selecting the first track: index 0 is already the target.
  assert.equal(isStaleRebuildStatus(expectPlaylistIndex(0, 1_000), 0, 1_010), false);
});
