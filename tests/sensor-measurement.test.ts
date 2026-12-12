import assert from "node:assert/strict";
import test from "node:test";
import {
  getCorrectedAngles,
  getLevelReferenceAngles,
  getLinearMeasurement,
  getMotionThreshold,
  isWithinLevelTolerance,
} from "../utils/sensorMeasurement.ts";

test("vertical level uses the upright reference before calibration and zero offsets", () => {
  const reference = getLevelReferenceAngles(
    { pitch: 2, roll: -89 },
    "vertical",
  );
  const corrected = getCorrectedAngles(
    reference,
    { pitch: 1, roll: 0 },
    { pitch: 0, roll: 1 },
  );
  assert.deepEqual(corrected, { pitch: 1, roll: 0 });
  assert.equal(isWithinLevelTolerance(corrected, "vertical"), true);
  assert.equal(
    isWithinLevelTolerance({ pitch: 90, roll: 1 }, "horizontal"),
    true,
  );
  assert.equal(isWithinLevelTolerance({ pitch: 2, roll: 1 }, "flat"), false);
});

test("motion and vibration share acceleration conversion and preserve threshold units", () => {
  assert.deepEqual(getLinearMeasurement(), {
    linear: { x: 0, y: 0, z: 0 },
    linearMagnitude: 0,
    motionIntensity: 0,
  });
  const measurement = getLinearMeasurement({ x: 0.3, y: 0.4, z: 0 });
  assert.equal(measurement.linearMagnitude, 0.5);
  assert.equal(measurement.motionIntensity, 4.903325);
  assert.equal(getMotionThreshold(0), 0.2);
  assert.ok(Math.abs(getMotionThreshold(100) - 0.02) < 1e-10);
});
