import assert from "node:assert/strict";
import test from "node:test";

import { getMusicTrackTitle as formatMusicTrackTitle } from "../components/music/musicDisplayUtils.ts";
import { calculateWaveform } from "../components/music/visualizerProcessing.ts";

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
  assert.equal(
    formatMusicTrackTitle("မြန်မာ (Official Lyrics)"),
    "မြန်မာ",
  );
  assert.equal(formatMusicTrackTitle("Artist - မြန်မာစကား.mp3"), "မြန်မာစကား");
});
