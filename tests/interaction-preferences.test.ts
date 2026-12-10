import assert from "node:assert/strict";
import test from "node:test";
import { parseHapticsEnabled } from "../services/interactionPreferencesStore.ts";
import {
  DEFAULT_MOTION_PREFERENCES,
  parseMotionPreferences,
  serializeMotionPreferences,
} from "../services/motionPreferencesStore.ts";
import {
  getFeatureIconAnimationPreset,
  getStaggerDelay,
  resolveMusicMotionPreferences,
  resolveMotionPreferences,
} from "../theme/motion.ts";

test("haptic feedback defaults to enabled and validates the stored preference", () => {
  assert.equal(parseHapticsEnabled(null), true);
  assert.equal(parseHapticsEnabled("true"), true);
  assert.equal(parseHapticsEnabled("false"), false);
  assert.equal(parseHapticsEnabled("invalid"), true);
});

test("stagger delays increase in order and remain capped", () => {
  assert.equal(getStaggerDelay(-1), 0);
  assert.equal(getStaggerDelay(0), 0);
  assert.equal(getStaggerDelay(3), 135);
  assert.equal(getStaggerDelay(6), 250);
  assert.equal(getStaggerDelay(20), 250);
});

test("motion preferences default safely and migrate partial saved settings", () => {
  assert.deepEqual(parseMotionPreferences(null), DEFAULT_MOTION_PREFERENCES);
  assert.deepEqual(
    parseMotionPreferences({ mode: "expressive", playbackIndicator: false }),
    {
      ...DEFAULT_MOTION_PREFERENCES,
      mode: "expressive",
      playbackIndicator: false,
    },
  );
  assert.equal(
    parseMotionPreferences({ mode: "unrecognized" }).mode,
    "balanced",
  );
  assert.deepEqual(
    parseMotionPreferences(
      JSON.parse(
        serializeMotionPreferences({
          ...DEFAULT_MOTION_PREFERENCES,
          mode: "performance",
          collapsingHeader: false,
        }),
      ),
    ),
    {
      ...DEFAULT_MOTION_PREFERENCES,
      mode: "performance",
      collapsingHeader: false,
    },
  );
});

test("motion mode and system reduced motion gate decorative effects", () => {
  const performance = resolveMotionPreferences(
    { ...DEFAULT_MOTION_PREFERENCES, mode: "performance" },
    false,
  );
  assert.equal(performance.pressAnimations, true);
  assert.equal(performance.entranceAnimations, false);
  assert.equal(performance.transitionDuration, 90);

  const expressive = resolveMotionPreferences(
    { ...DEFAULT_MOTION_PREFERENCES, mode: "expressive" },
    true,
  );
  assert.equal(expressive.pressAnimations, false);
  assert.equal(expressive.featureIconAnimations, false);
  assert.equal(expressive.playbackIndicator, false);

  const none = resolveMotionPreferences(
    { ...DEFAULT_MOTION_PREFERENCES, mode: "none" },
    false,
  );
  assert.equal(none.pressAnimations, false);
  assert.equal(none.transitionDuration, 0);
});

test("feature icon presets are stable and cover root and grouped feature IDs", () => {
  assert.deepEqual(getFeatureIconAnimationPreset("radio"), {
    animation: "signal",
    duration: 500,
  });

  test("music motion follows global mode and system reduced-motion limits", () => {
    const balanced = resolveMusicMotionPreferences(
      DEFAULT_MOTION_PREFERENCES,
      false,
    );
    assert.equal(balanced.playbackIndicator, true);
    assert.equal(balanced.activeTrackTransitions, true);
    assert.equal(balanced.expressiveArtwork, false);

    const expressive = resolveMusicMotionPreferences(
      { ...DEFAULT_MOTION_PREFERENCES, mode: "expressive" },
      false,
    );
    assert.equal(expressive.expressiveArtwork, true);

    const reduced = resolveMusicMotionPreferences(
      { ...DEFAULT_MOTION_PREFERENCES, mode: "expressive" },
      true,
    );
    assert.equal(reduced.enabled, false);
    assert.equal(reduced.playbackIndicator, false);
    assert.equal(reduced.artworkAnimations, false);
  });
  assert.equal(
    getFeatureIconAnimationPreset("sensor-compass")?.animation,
    "compass",
  );
  assert.equal(
    getFeatureIconAnimationPreset("utility-battery")?.animation,
    "gear",
  );
  assert.equal(getFeatureIconAnimationPreset("unknown"), undefined);
});
