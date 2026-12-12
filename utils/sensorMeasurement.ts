import { getMagnitude } from "./sensorMath.ts";

export const GRAVITY = 9.80665;

export const LEVEL_TOLERANCE = 1.5;

export type AxisValues = { pitch: number; roll: number };

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

type LevelMode = "horizontal" | "vertical" | "flat";
type Vector = Parameters<typeof getMagnitude>[0];

export function getLevelReferenceAngles(
  angles: AxisValues,
  mode: LevelMode,
): AxisValues {
  return mode === "vertical"
    ? { pitch: angles.pitch, roll: 90 - Math.abs(angles.roll) }
    : angles;
}

export function getCorrectedAngles(
  angles: AxisValues,
  calibration: AxisValues,
  zero: AxisValues,
): AxisValues {
  return {
    pitch: angles.pitch - calibration.pitch - zero.pitch,
    roll: angles.roll - calibration.roll - zero.roll,
  };
}

export function getLinearMeasurement(reading?: Vector) {
  const linear = reading
    ? { x: reading.x * GRAVITY, y: reading.y * GRAVITY, z: reading.z * GRAVITY }
    : { x: 0, y: 0, z: 0 };
  const linearMagnitude = reading ? getMagnitude(reading) : 0;
  return {
    linear,
    linearMagnitude,
    motionIntensity: linearMagnitude * GRAVITY,
  };
}

export function getMotionThreshold(sensitivity: number): number {
  return 0.2 - (sensitivity / 100) * 0.18;
}

export function isWithinLevelTolerance(
  angles: AxisValues,
  mode: LevelMode,
): boolean {
  return mode === "horizontal"
    ? Math.abs(angles.roll) <= LEVEL_TOLERANCE
    : Math.max(Math.abs(angles.pitch), Math.abs(angles.roll)) <=
        LEVEL_TOLERANCE;
}
