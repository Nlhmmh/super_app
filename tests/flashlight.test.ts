import assert from "node:assert/strict";
import test from "node:test";
import { createSosPattern, getAutoOffDeadline, remainingTimeSeconds } from "../services/flashlight.ts";

test("SOS pattern uses International Morse timing for ... --- ...", () => {
  const pattern = createSosPattern(100);
  const onPulses = pattern.filter((pulse) => pulse.on);
  assert.deepEqual(onPulses.map((pulse) => pulse.durationMs), [
    100, 100, 100, 300, 300, 300, 100, 100, 100,
  ]);
  assert.deepEqual(
    pattern.filter((pulse) => !pulse.on).map((pulse) => pulse.durationMs),
    [100, 100, 300, 100, 100, 300, 100, 100, 700],
  );
  assert.equal(pattern.at(-1)?.on, false);
  assert.equal(pattern.at(-1)?.durationMs, 700);
  assert.throws(() => createSosPattern(0), RangeError);
});

test("auto-off time is deadline-based and handles expiry", () => {
  assert.equal(getAutoOffDeadline(30, 1_000), 31_000);
  assert.equal(remainingTimeSeconds(31_000, 30_001), 1);
  assert.equal(remainingTimeSeconds(31_000, 31_001), 0);
  assert.throws(() => getAutoOffDeadline(0), RangeError);
});
