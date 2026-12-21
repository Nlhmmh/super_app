import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateSpectrum,
  calculateWaveform,
  createVisualizerBuffers,
  VISUALIZER_PROFILES,
} from "../components/music/visualizerProcessing.ts";

test("waveform peaks follow the loudest frame in each slice", () => {
  const frames = new Array<number>(256).fill(0);
  frames[10] = 0.5;
  frames[200] = -0.25;
  const buffers = createVisualizerBuffers(VISUALIZER_PROFILES.batterySaver);
  const waveform = calculateWaveform(frames, buffers.waveform);
  assert.equal(waveform.length, 36);
  // 256 frames / 36 points: frame 10 is in slice 1, frame 200 in slice 28.
  assert.ok(Math.abs((waveform[1] ?? 0) - 0.5) < 1e-6);
  assert.ok(Math.abs((waveform[28] ?? 0) - 0.25) < 1e-6);
  // Float32 storage makes the 0.04 floor slightly less than 0.04.
  assert.ok(Math.abs((waveform[2] ?? 0) - 0.04) < 1e-6);
});

test("spectrum concentrates a bin-centered sine in its band", () => {
  const profile = VISUALIZER_PROFILES.highQuality;
  const buffers = createVisualizerBuffers(profile);
  // Bin-centered sine at FFT bin 32 of 256 (= maximumBin/4).
  const frames = Array.from({ length: 256 }, (_, index) =>
    Math.sin((2 * Math.PI * 32 * index) / 256),
  );
  const magnitudes = calculateSpectrum(frames, profile, buffers);
  assert.equal(magnitudes.length, profile.bands);
  let peakBand = 0;
  for (let band = 1; band < magnitudes.length; band += 1) {
    if ((magnitudes[band] ?? 0) > (magnitudes[peakBand] ?? 0)) peakBand = band;
  }
  // Band edges are geometric: bin 32 falls in band 17 of 24.
  assert.equal(peakBand, 17);
  assert.ok((magnitudes[peakBand] ?? 0) > 0.2);
  for (const magnitude of magnitudes) {
    assert.ok(magnitude >= 0.04 - 1e-6 && magnitude <= 1);
  }
});

test("silent frames produce the spectrum floor", () => {
  const profile = VISUALIZER_PROFILES.batterySaver;
  const buffers = createVisualizerBuffers(profile);
  const magnitudes = calculateSpectrum(
    new Array<number>(64).fill(0),
    profile,
    buffers,
  );
  assert.equal(magnitudes.length, profile.bands);
  for (const magnitude of magnitudes) {
    assert.ok(Math.abs(magnitude - 0.04) < 1e-6);
  }
});
