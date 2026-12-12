import {
  getAdjacentQueueIndex,
  moveTrackInQueue,
  shuffleTracks,
} from "../services/music/playbackQueue.ts";
import assert from "node:assert/strict";
import test from "node:test";

import { getMusicTrackTitle as formatMusicTrackTitle } from "../components/music/musicDisplayUtils.ts";
import { shouldClearPlaylistPlaybackIntent } from "../components/music/musicPlaybackUtils.ts";
import { calculateWaveform } from "../components/music/visualizerProcessing.ts";
import {
  getMusicProgressDuration,
  getMusicPlayerHeightAfterGesture,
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

test("player accepts deliberate slow pulls in both directions on tall screens", () => {
  assert.equal(shouldExpandMusicPlayerAfterGesture(100, 640, -0.2), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(30, 640, -0.2), false);
  assert.equal(shouldExpandMusicPlayerAfterGesture(540, 640, 0.2, true), false);
  assert.equal(shouldExpandMusicPlayerAfterGesture(610, 640, 0.2, true), true);
  assert.equal(shouldExpandMusicPlayerAfterGesture(0, 0, -1), false);
});
