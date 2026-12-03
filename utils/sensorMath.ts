import type { AccelerometerMeasurement } from "expo-sensors";

const DEGREES_PER_RADIAN = 180 / Math.PI;

export type SensorAngles = {
  pitch: number;
  roll: number;
};

export function getSensorAngles(
  reading: Pick<AccelerometerMeasurement, "x" | "y" | "z">,
): SensorAngles {
  return {
    pitch:
      Math.atan2(reading.x, Math.sqrt(reading.y ** 2 + reading.z ** 2)) *
      DEGREES_PER_RADIAN,
    roll: Math.atan2(reading.y, Math.abs(reading.z)) * DEGREES_PER_RADIAN,
  };
}

export function getMagnitude(
  reading: Pick<AccelerometerMeasurement, "x" | "y" | "z">,
): number {
  return Math.sqrt(reading.x ** 2 + reading.y ** 2 + reading.z ** 2);
}
